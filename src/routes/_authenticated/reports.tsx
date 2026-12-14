import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Download, Search } from "lucide-react";
import { PageHeader, Panel } from "@/components/app-shell";
import { ExpiryBadge } from "@/components/expiry-badge";
import { ProductStockDetails, type StockDetailsProduct } from "@/components/product-stock-details";
import { ProductionDetailsDialog, type ProductionDetail } from "@/components/production-details";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { rowsOf } from "@/lib/db";
import { pageHead } from "@/lib/meta";
import {
  downloadExcel,
  money,
  qty,
  quantityLabel,
  stockMovementTotals,
  totalPackWeight,
  weightInKilograms,
} from "@/lib/stock";
import { totalSubProductWeight } from "@/lib/transaction-rules";
import { parseWarehouseNote, warehouseDisplayName } from "@/lib/warehouse";

export const Route = createFileRoute("/_authenticated/reports")({
  head: () =>
    pageHead("Reports", "Stock and transaction reports with date filters and Excel export."),
  component: Reports,
});

type Report = {
  key: string;
  label: string;
  cols: string[];
  rows: Record<string, unknown>[];
  dateField?: string;
  productionDetails?: ProductionDetail[];
};

async function load(): Promise<Report[]> {
  const [
    lots,
    batches,
    products,
    suppliers,
    purchases,
    sales,
    saleReturns,
    purchaseReturns,
    warehouseMovements,
    subProducts,
    productionRows,
    currentStock,
    scanMovements,
  ] = await Promise.all([
    rowsOf("purchase_stock", "*", (q) => q.order("purchase_date", { ascending: true })),
    rowsOf("production_stock", "*", (q) => q.order("manufactured_on", { ascending: true })),
    rowsOf("products", "id,name,type,unit,quantity_unit,barcode,qty,created_at"),
    rowsOf("suppliers", "id,name"),
    rowsOf("purchases", "*, supplier:suppliers(name), product:products(name,quantity_unit)", (q) =>
      q.order("purchase_date", { ascending: false }),
    ),
    rowsOf(
      "sales",
      "*, customer:customers(name), product:products(name,qty,unit,quantity_unit), batch:productions(batch_no)",
      (q) => q.order("sale_date", { ascending: false }),
    ),
    rowsOf(
      "sales_returns",
      "*, customer:customers(name), product:products(name,qty,unit,quantity_unit), batch:productions(batch_no)",
      (q) => q.order("created_at", { ascending: false }),
    ),
    rowsOf(
      "purchase_returns",
      "*, supplier:suppliers(name), product:products(name,qty,unit,quantity_unit)",
      (q) => q.order("created_at", { ascending: false }),
    ),
    rowsOf("stock_movements", "*, product:products(name,barcode,unit,quantity_unit,qty)", (q) =>
      q.eq("kind", "adjust").like("note", "WH|%").order("id", { ascending: false }),
    ),
    rowsOf(
      "production_subproducts",
      "*, production:productions(batch_no, manufactured_on, product:products(name)), stock_product:products(name)",
      (q) => q.order("id", { ascending: false }),
    ),
    rowsOf(
      "productions",
      "*, product:products(name,qty,unit,quantity_unit), production_materials(id, used_qty, purchase:purchases(batch_no, unit), product:products(name,qty,unit,quantity_unit)), production_subproducts(id, product_id, name, barcode, qty, unit, weight, weight_unit, stock_product:products(name))",
      (q) => q.order("id", { ascending: false }),
    ),
    rowsOf("product_stock", "product_id,current_qty"),
    rowsOf("stock_movements", "product_id,qty_change", (q) =>
      q.in("kind", ["scan_in", "scan_out"]),
    ),
  ]);
  const pn = new Map(products.map((p) => [p.id, p]));
  const sn = new Map(suppliers.map((p) => [p.id, p.name]));
  const currentQty = new Map(
    currentStock.map((item) => [item.product_id, Number(item.current_qty)]),
  );
  const scanTotals = stockMovementTotals(
    scanMovements.map((movement) => ({
      product_id: Number(movement.product_id),
      qty_change: Number(movement.qty_change),
    })),
  );
  const purchaseLotBalance = new Map(
    lots.map((lot) => [lot.purchase_id, Number(lot.available_qty)]),
  );
  const batchBalance = new Map(
    batches.map((batch) => [batch.production_id, Number(batch.available_qty)]),
  );
  const raw = lots.map((l) => ({
    material: pn.get(l.product_id)?.name,
    lot: l.batch_no,
    supplier: sn.get(l.supplier_id),
    purchased_on: l.purchase_date,
    expiry: l.expiry_date,
    purchased: Number(l.purchased_qty),
    returned: Number(l.returned_qty),
    used: Number(l.used_qty),
    balance: Number(l.available_qty),
    purchased_weight: totalPackWeight(l.purchased_qty, pn.get(l.product_id)?.qty),
    returned_weight: totalPackWeight(l.returned_qty, pn.get(l.product_id)?.qty),
    used_weight: totalPackWeight(l.used_qty, pn.get(l.product_id)?.qty),
    balance_weight: totalPackWeight(l.available_qty, pn.get(l.product_id)?.qty),
    quantity_unit: pn.get(l.product_id)?.quantity_unit ?? "Nos",
    weight_unit: pn.get(l.product_id)?.unit,
  }));
  const fg = batches.map((b) => ({
    production_id: b.production_id,
    product: pn.get(b.product_id)?.name,
    batch: b.batch_no,
    made_on: b.manufactured_on?.slice(0, 10),
    produced: Number(b.produced_qty),
    sold: Number(b.sold_qty),
    returned: Number(b.returned_qty),
    balance: Number(b.available_qty),
    produced_weight: totalPackWeight(b.produced_qty, pn.get(b.product_id)?.qty),
    sold_weight: totalPackWeight(b.sold_qty, pn.get(b.product_id)?.qty),
    returned_weight: totalPackWeight(b.returned_qty, pn.get(b.product_id)?.qty),
    balance_weight: totalPackWeight(b.available_qty, pn.get(b.product_id)?.qty),
    quantity_unit: pn.get(b.product_id)?.quantity_unit ?? "Nos",
    weight_unit: pn.get(b.product_id)?.unit,
  }));
  const productionSubProducts = subProducts.map((subProduct) => ({
    production_id: subProduct.production_id,
    date: subProduct.production?.manufactured_on?.slice(0, 10),
    product: subProduct.production?.product?.name,
    batch: subProduct.production?.batch_no,
    sub_product: subProduct.name,
    stock_product: subProduct.stock_product?.name,
    barcode: subProduct.barcode,
    qty: Number(subProduct.qty),
    unit: subProduct.unit,
    weight: Number(subProduct.weight),
    weight_unit: subProduct.weight_unit,
    total_weight: totalSubProductWeight(subProduct.qty, subProduct.weight),
  }));
  const productionDetails = productionRows as ProductionDetail[];
  const purchased = purchases.map((p) => ({
    date: p.purchase_date ?? p.created_at?.slice(0, 10),
    invoice: p.invoice_no,
    purchase_order: p.purchase_order,
    lot: p.batch_no,
    supplier: p.supplier?.name,
    material: p.product?.name,
    qty: Number(p.qty),
    balance: purchaseLotBalance.get(p.id) ?? 0,
    total_weight: totalPackWeight(p.qty, pn.get(p.product_id)?.qty),
    balance_weight: totalPackWeight(purchaseLotBalance.get(p.id) ?? 0, pn.get(p.product_id)?.qty),
    weight_unit: pn.get(p.product_id)?.unit,
    quantity_unit: pn.get(p.product_id)?.quantity_unit ?? "Nos",
    rate: Number(p.price),
    amount: Number(p.qty) * Number(p.price),
    expiry: p.expiry_date,
  }));
  const sold = sales.map((s) => ({
    date: s.sale_date ?? s.created_at?.slice(0, 10),
    invoice: s.invoice_no,
    customer: s.customer?.name,
    product: s.product?.name,
    batch: s.batch?.batch_no,
    salesperson: s.sales_name,
    qty: Number(s.qty),
    balance: batchBalance.get(s.production_id) ?? 0,
    total_weight: totalPackWeight(s.qty, pn.get(s.product_id)?.qty),
    balance_weight: totalPackWeight(
      batchBalance.get(s.production_id) ?? 0,
      pn.get(s.product_id)?.qty,
    ),
    weight_unit: pn.get(s.product_id)?.unit,
    quantity_unit: pn.get(s.product_id)?.quantity_unit ?? "Nos",
    rate: Number(s.price),
    amount: Number(s.qty) * Number(s.price),
  }));
  const salesReturned = saleReturns.map((r) => ({
    date: r.created_at?.slice(0, 10),
    invoice: r.invoice_no,
    customer: r.customer?.name,
    product: r.product?.name,
    batch: r.batch?.batch_no,
    qty: Number(r.return_qty),
    balance: batchBalance.get(r.production_id) ?? 0,
    total_weight: totalPackWeight(r.return_qty, pn.get(r.product_id)?.qty),
    balance_weight: totalPackWeight(
      batchBalance.get(r.production_id) ?? 0,
      pn.get(r.product_id)?.qty,
    ),
    weight_unit: pn.get(r.product_id)?.unit,
    quantity_unit: pn.get(r.product_id)?.quantity_unit ?? "Nos",
    rate: Number(r.price),
    credit: Number(r.return_qty) * Number(r.price),
    reason: r.description,
  }));
  const purchasesReturned = purchaseReturns.map((r) => ({
    date: r.created_at?.slice(0, 10),
    invoice: r.invoice_no,
    supplier: r.supplier?.name,
    material: r.product?.name,
    lot: r.batch_no,
    qty: Number(r.return_qty),
    balance: purchaseLotBalance.get(r.purchase_id) ?? 0,
    total_weight: totalPackWeight(r.return_qty, pn.get(r.product_id)?.qty),
    balance_weight: totalPackWeight(
      purchaseLotBalance.get(r.purchase_id) ?? 0,
      pn.get(r.product_id)?.qty,
    ),
    weight_unit: pn.get(r.product_id)?.unit,
    quantity_unit: pn.get(r.product_id)?.quantity_unit ?? "Nos",
    rate: Number(r.price),
    credit: Number(r.return_qty) * Number(r.price),
    reason: r.description,
  }));
  const warehouse = warehouseMovements.map((m) => {
    const meta = parseWarehouseNote(m.note);
    const change = Number(m.qty_change);
    return {
      date: m.created_at?.slice(0, 10),
      time: m.created_at ? new Date(m.created_at).toLocaleTimeString("en-IN") : "",
      warehouse: meta ? warehouseDisplayName(meta.warehouse) : "—",
      type: change >= 0 ? "Stock in" : "Stock out",
      product: m.product?.name,
      barcode: m.product?.barcode,
      quantity: Math.abs(change),
      direction_qty: change,
      balance: currentQty.get(m.product_id) ?? 0,
      unit: m.product?.quantity_unit ?? "Nos",
      quantity_unit: m.product?.quantity_unit ?? "Nos",
      weight_change: totalPackWeight(change, m.product?.qty),
      weight_balance: totalPackWeight(currentQty.get(m.product_id) ?? 0, m.product?.qty),
      weight_unit: m.product?.unit,
      reference: meta?.note || "",
    };
  });
  const summary = new Map<
    string,
    {
      product_id?: number;
      product: string;
      barcode?: string | null;
      opening_qty?: number;
      created_at?: string | null;
      type: string;
      unit: string;
      weight_per_unit: number;
      weight_unit: string;
      quantity_unit: string;
      in: number;
      out: number;
      balance: number;
      in_weight: number;
      out_weight: number;
      balance_weight: number;
    }
  >();
  for (const l of lots) {
    const p = pn.get(l.product_id);
    const s = summary.get(`r${l.product_id}`) ?? {
      product_id: p?.id,
      product: p?.name,
      barcode: p?.barcode,
      opening_qty: 0,
      created_at: p?.created_at,
      type: "Raw material",
      unit: p?.quantity_unit ?? "Nos",
      quantity_unit: p?.quantity_unit ?? "Nos",
      weight_per_unit: Number(p?.qty ?? 0),
      weight_unit: p?.unit ?? "",
      in: 0,
      out: 0,
      balance: 0,
      in_weight: 0,
      out_weight: 0,
      balance_weight: 0,
    };
    s.in += Number(l.purchased_qty);
    s.out += Number(l.used_qty) + Number(l.returned_qty);
    s.balance = currentQty.get(l.product_id) ?? s.balance + Number(l.available_qty);
    s.in_weight += totalPackWeight(l.purchased_qty, p?.qty);
    s.out_weight += totalPackWeight(Number(l.used_qty) + Number(l.returned_qty), p?.qty);
    s.balance_weight = totalPackWeight(s.balance, p?.qty);
    summary.set(`r${l.product_id}`, s);
  }
  for (const b of batches) {
    const p = pn.get(b.product_id);
    const s = summary.get(`f${b.product_id}`) ?? {
      product_id: p?.id,
      product: p?.name,
      barcode: p?.barcode,
      opening_qty: 0,
      created_at: p?.created_at,
      type: "Finished good",
      unit: p?.quantity_unit ?? "Nos",
      quantity_unit: p?.quantity_unit ?? "Nos",
      weight_per_unit: Number(p?.qty ?? 0),
      weight_unit: p?.unit ?? "",
      in: 0,
      out: 0,
      balance: 0,
      in_weight: 0,
      out_weight: 0,
      balance_weight: 0,
    };
    s.in += Number(b.produced_qty) + Number(b.returned_qty);
    s.out += Number(b.sold_qty);
    s.balance = currentQty.get(b.product_id) ?? s.balance + Number(b.available_qty);
    s.in_weight += totalPackWeight(Number(b.produced_qty) + Number(b.returned_qty), p?.qty);
    s.out_weight += totalPackWeight(b.sold_qty, p?.qty);
    s.balance_weight = totalPackWeight(s.balance, p?.qty);
    summary.set(`f${b.product_id}`, s);
  }
  for (const p of products) {
    const key = `${p.type === "purchase" ? "r" : "f"}${p.id}`;
    const currentBalance = currentQty.get(p.id);
    const stockQty = currentBalance ?? 0;
    const scans = scanTotals.get(p.id) ?? { in: 0, out: 0 };
    let s = summary.get(key);
    if (!s && stockQty <= 0 && scans.in === 0 && scans.out === 0) continue;
    if (!s) {
      s = {
        product_id: p.id,
        product: p.name,
        barcode: p.barcode,
        opening_qty: 0,
        created_at: p.created_at,
        type: p.type === "purchase" ? "Raw material" : "Finished good",
        unit: p.quantity_unit ?? "Nos",
        quantity_unit: p.quantity_unit ?? "Nos",
        weight_per_unit: Number(p.qty ?? 0),
        weight_unit: p.unit ?? "",
        in: 0,
        out: 0,
        balance: stockQty,
        in_weight: 0,
        out_weight: 0,
        balance_weight: 0,
      };
    }
    s.in += scans.in;
    s.out += scans.out;
    if (currentBalance != null) s.balance = currentBalance;
    s.in_weight += totalPackWeight(scans.in, p.qty);
    s.out_weight += totalPackWeight(scans.out, p.qty);
    s.balance_weight = totalPackWeight(s.balance, p.qty);
    summary.set(key, s);
  }
  const sum = [...summary.values()];
  return [
    {
      key: "summary",
      label: "Stock by product",
      cols: [
        "product",
        "type",
        "in",
        "out",
        "balance",
        "quantity_unit",
        "in_weight",
        "out_weight",
        "balance_weight",
        "weight_unit",
      ],
      rows: sum,
    },
    {
      key: "raw",
      label: "Raw material lots",
      cols: Object.keys(
        raw[0] ?? {
          material: 0,
          lot: 0,
          supplier: 0,
          purchased_on: 0,
          expiry: 0,
          purchased: 0,
          returned: 0,
          used: 0,
          balance: 0,
          quantity_unit: 0,
          purchased_weight: 0,
          returned_weight: 0,
          used_weight: 0,
          balance_weight: 0,
          weight_unit: 0,
        },
      ),
      rows: raw,
      dateField: "purchased_on",
    },
    {
      key: "fg",
      label: "Finished batches",
      cols: [
        "product",
        "batch",
        "made_on",
        "produced",
        "sold",
        "returned",
        "balance",
        "quantity_unit",
        "produced_weight",
        "sold_weight",
        "returned_weight",
        "balance_weight",
        "weight_unit",
      ],
      rows: fg,
      dateField: "made_on",
      productionDetails,
    },
    {
      key: "production-subproducts",
      label: "Production sub-products",
      cols: [
        "date",
        "product",
        "batch",
        "sub_product",
        "stock_product",
        "barcode",
        "qty",
        "unit",
        "weight",
        "weight_unit",
        "total_weight",
      ],
      rows: productionSubProducts,
      dateField: "date",
      productionDetails,
    },
    {
      key: "purchases",
      label: "Purchases",
      cols: Object.keys(
        purchased[0] ?? {
          date: 0,
          invoice: 0,
          purchase_order: 0,
          lot: 0,
          supplier: 0,
          material: 0,
          qty: 0,
          balance: 0,
          quantity_unit: 0,
          total_weight: 0,
          balance_weight: 0,
          weight_unit: 0,
          rate: 0,
          amount: 0,
          expiry: 0,
        },
      ),
      rows: purchased,
      dateField: "date",
    },
    {
      key: "sales",
      label: "Sales",
      cols: Object.keys(
        sold[0] ?? {
          date: 0,
          invoice: 0,
          customer: 0,
          product: 0,
          batch: 0,
          salesperson: 0,
          qty: 0,
          balance: 0,
          quantity_unit: 0,
          total_weight: 0,
          balance_weight: 0,
          weight_unit: 0,
          rate: 0,
          amount: 0,
        },
      ),
      rows: sold,
      dateField: "date",
    },
    {
      key: "sales-returns",
      label: "Sales returns",
      cols: Object.keys(
        salesReturned[0] ?? {
          date: 0,
          invoice: 0,
          customer: 0,
          product: 0,
          batch: 0,
          qty: 0,
          balance: 0,
          quantity_unit: 0,
          total_weight: 0,
          balance_weight: 0,
          weight_unit: 0,
          rate: 0,
          credit: 0,
          reason: 0,
        },
      ),
      rows: salesReturned,
      dateField: "date",
    },
    {
      key: "purchase-returns",
      label: "Purchase returns",
      cols: Object.keys(
        purchasesReturned[0] ?? {
          date: 0,
          invoice: 0,
          supplier: 0,
          material: 0,
          lot: 0,
          qty: 0,
          balance: 0,
          quantity_unit: 0,
          total_weight: 0,
          balance_weight: 0,
          weight_unit: 0,
          rate: 0,
          credit: 0,
          reason: 0,
        },
      ),
      rows: purchasesReturned,
      dateField: "date",
    },
    {
      key: "warehouse",
      label: "Warehouse stock",
      cols: Object.keys(
        warehouse[0] ?? {
          date: 0,
          time: 0,
          warehouse: 0,
          type: 0,
          product: 0,
          barcode: 0,
          quantity: 0,
          direction_qty: 0,
          balance: 0,
          unit: 0,
          quantity_unit: 0,
          weight_change: 0,
          weight_balance: 0,
          weight_unit: 0,
          reference: 0,
        },
      ),
      rows: warehouse,
      dateField: "date",
    },
  ];
}

function Reports() {
  const d = useQuery({ queryKey: ["stock", "reports"], queryFn: load });
  const [tab, setTab] = useState("summary");
  const [search, setSearch] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [productionDetail, setProductionDetail] = useState<ProductionDetail | null>(null);
  const [stockProductDetail, setStockProductDetail] = useState<StockDetailsProduct | null>(null);
  const r = d.data?.find((x) => x.key === tab);
  const filteredRows = useMemo(() => {
    if (!r) return [];
    const term = search.trim().toLowerCase();
    return r.rows.filter((row) => {
      const date = r.dateField ? String(row[r.dateField] ?? "").slice(0, 10) : "";
      return (
        (!term ||
          r.cols.some((col) =>
            String(row[col] ?? "")
              .toLowerCase()
              .includes(term),
          )) &&
        (!from || (!!date && date >= from)) &&
        (!to || (!!date && date <= to))
      );
    });
  }, [r, search, from, to]);
  const amountKey = r?.cols.includes("amount")
    ? "amount"
    : r?.cols.includes("credit")
      ? "credit"
      : null;
  const amountTotal = amountKey
    ? filteredRows.reduce((n, row) => n + Number(row[amountKey] ?? 0), 0)
    : null;
  const reportWeightKey =
    r?.key === "summary" || r?.key === "raw" || r?.key === "fg"
      ? "balance_weight"
      : r?.key === "warehouse"
        ? "weight_change"
        : ["purchases", "sales", "purchase-returns", "sales-returns"].includes(r?.key ?? "")
          ? "total_weight"
          : null;
  const reportWeightTotal =
    reportWeightKey &&
    filteredRows.length &&
    filteredRows.every(
      (row) => weightInKilograms(row[reportWeightKey], String(row["weight_unit"] ?? "")) != null,
    )
      ? filteredRows.reduce(
          (total, row) =>
            total +
            (weightInKilograms(row[reportWeightKey], String(row["weight_unit"] ?? "")) ?? 0),
          0,
        )
      : null;
  const reportWeightUnit = reportWeightTotal != null ? "kg" : "";
  const warehouseTotals =
    r?.key === "warehouse"
      ? filteredRows.reduce<{ in: number; out: number; net: number }>(
          (acc, row) => {
            const change = Number(row["direction_qty"] ?? 0);
            if (change >= 0) acc.in += change;
            else acc.out += Math.abs(change);
            acc.net += change;
            return acc;
          },
          { in: 0, out: 0, net: 0 },
        )
      : null;
  const productionById = new Map(
    (r?.productionDetails ?? []).map((production) => [Number(production.id), production]),
  );
  const stockProductById = new Map<number, StockDetailsProduct>();
  for (const row of d.data?.find((report) => report.key === "summary")?.rows ?? []) {
    const id = Number(row["product_id"]);
    if (!Number.isFinite(id)) continue;
    stockProductById.set(id, {
      id,
      name: String(row["product"] ?? ""),
      type: typeof row["type"] === "string" ? row["type"] : null,
      unit: typeof row["unit"] === "string" ? row["unit"] : null,
      quantity_unit: typeof row["quantity_unit"] === "string" ? row["quantity_unit"] : null,
      qty: Number(row["weight_per_unit"] ?? 0),
      barcode: typeof row["barcode"] === "string" ? row["barcode"] : null,
      current_qty: Number(row["balance"] ?? 0),
      opening_qty: Number(row["opening_qty"] ?? 0),
      created_at: typeof row["created_at"] === "string" ? row["created_at"] : null,
    });
  }
  const subProductWeightKg =
    r?.key === "production-subproducts"
      ? filteredRows.reduce(
          (total, row) =>
            total + Number(row["total_weight"] ?? 0) / (row["weight_unit"] === "g" ? 1000 : 1),
          0,
        )
      : null;
  return (
    <>
      <PageHeader
        title="Reports"
        description="Filter stock, production sub-products, purchases, sales, returns and warehouse reports; click a stock product or balance for full history."
        actions={
          <Button
            variant="outline"
            disabled={!filteredRows.length}
            onClick={() =>
              r &&
              downloadExcel(
                `${r.key}-report`,
                filteredRows.map((row) => Object.fromEntries(r.cols.map((col) => [col, row[col]]))),
              )
            }
          >
            <Download className="size-4" /> Download Excel
          </Button>
        }
      />
      <Tabs value={tab} onValueChange={setTab} className="mb-4">
        <TabsList>
          {(d.data ?? []).map((x) => (
            <TabsTrigger key={x.key} value={x.key}>
              {x.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <Panel className="mb-4 flex flex-wrap items-end gap-3 p-3">
        <div className="relative min-w-48 flex-1">
          <Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
          <Input
            className="pl-8"
            placeholder="Search report…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <label className="grid gap-1 text-xs text-muted-foreground">
          From
          <Input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            disabled={!r?.dateField}
          />
        </label>
        <label className="grid gap-1 text-xs text-muted-foreground">
          To
          <Input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            disabled={!r?.dateField}
          />
        </label>
        <div className="pb-2 text-xs text-muted-foreground">
          {filteredRows.length} records
          {amountTotal != null ? ` · Total ${money(amountTotal)}` : ""}
          {warehouseTotals
            ? ` · In ${qty(warehouseTotals.in)} · Out ${qty(warehouseTotals.out)} · Net ${qty(warehouseTotals.net)}`
            : ""}
          {reportWeightTotal != null
            ? ` · Weight ${qty(reportWeightTotal)} ${reportWeightUnit}`
            : ""}
          {subProductWeightKg != null ? ` · Sub-product weight ${qty(subProductWeightKg)} kg` : ""}
        </div>
      </Panel>
      <Panel className="overflow-x-auto">
        {d.isLoading && <p className="p-6 text-center text-sm text-muted-foreground">Loading…</p>}
        {d.error && (
          <p className="p-6 text-center text-sm text-destructive">{(d.error as Error).message}</p>
        )}
        {r && (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-muted/60 text-left text-xs uppercase tracking-wide text-muted-foreground">
                {r.cols.map((c) => (
                  <th key={c} className="px-3 py-2 font-medium">
                    {c.replace(/_/g, " ")}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {!filteredRows.length && (
                <tr>
                  <td colSpan={99} className="px-3 py-10 text-center text-muted-foreground">
                    No records match these filters.
                  </td>
                </tr>
              )}
              {filteredRows.map((row, i) => (
                <tr key={i} className="border-b last:border-0">
                  {r.cols.map((c) => {
                    const linkedProduction = row["production_id"]
                      ? productionById.get(Number(row["production_id"]))
                      : undefined;
                    const stockProduct =
                      r.key === "summary" ? stockProductById.get(Number(row["product_id"])) : null;
                    return (
                      <td
                        key={c}
                        className={`px-3 py-2 ${typeof row[c] === "number" ? "num text-right" : ""}`}
                      >
                        {stockProduct && c === "product" ? (
                          <Button
                            variant="link"
                            className="h-auto p-0 font-medium"
                            onClick={() => setStockProductDetail(stockProduct)}
                          >
                            {String(row[c] ?? "—")}
                          </Button>
                        ) : stockProduct && c === "balance" ? (
                          <Button
                            variant="link"
                            className="h-auto p-0 font-medium"
                            aria-label={`View stock history for ${stockProduct.name}`}
                            onClick={() => setStockProductDetail(stockProduct)}
                          >
                            {quantityLabel(Number(row[c] ?? 0), stockProduct.quantity_unit)}
                          </Button>
                        ) : c === "product" && linkedProduction ? (
                          <Button
                            variant="link"
                            className="h-auto p-0 font-medium"
                            onClick={() => setProductionDetail(linkedProduction)}
                          >
                            {String(row[c] ?? "—")}
                          </Button>
                        ) : typeof row[c] === "number" ? (
                          ["rate", "amount", "credit"].includes(c) ? (
                            money(row[c] as number)
                          ) : (
                            qty(row[c] as number)
                          )
                        ) : c === "expiry" ? (
                          <ExpiryBadge date={typeof row[c] === "string" ? row[c] : null} />
                        ) : (
                          String(row[c] ?? "—")
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>
      <ProductionDetailsDialog
        production={productionDetail}
        onClose={() => setProductionDetail(null)}
      />
      <Dialog
        open={!!stockProductDetail}
        onOpenChange={(isOpen) => !isOpen && setStockProductDetail(null)}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-6xl">
          <DialogHeader>
            <DialogTitle>Stock history · {stockProductDetail?.name ?? ""}</DialogTitle>
          </DialogHeader>
          {stockProductDetail && <ProductStockDetails product={stockProductDetail} />}
        </DialogContent>
      </Dialog>
    </>
  );
}
