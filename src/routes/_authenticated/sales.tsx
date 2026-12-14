import { createFileRoute } from "@tanstack/react-router";
import { CrudPage, id, n, s, type CrudConfig } from "@/components/crud-page";
import { money, packWeightLabel, qty, saleReturnable } from "@/lib/stock";
import { pageHead } from "@/lib/meta";
import { rowsOf, tableSource, toOptions } from "@/lib/db";
import { assertTallyTransactionCanBeDeleted, syncTallyRecord } from "@/lib/tally-sync";

const returnedQty = (sale: { sales_returns?: { return_qty: number | string }[] }) =>
  (sale.sales_returns ?? []).reduce((total, item) => total + Number(item.return_qty), 0);

const config: CrudConfig = {
  transaction: {
    date: "sale_date",
    quantity: "qty",
    selection: "production_id",
    lookup: "batches",
    available: "available_qty",
    weightPerUnit: "qty",
  },
  title: "Sales",
  description: "Finished goods sold from production batches.",
  table: "sales",
  source: tableSource(
    "sales",
    "*, customer:customers(name), product:products(name,qty,unit), batch:productions(batch_no), sales_returns(return_qty)",
  ),
  noun: "Sale",
  afterSave: (id) => syncTallyRecord("sale", id),
  beforeDelete: (row) => {
    assertTallyTransactionCanBeDeleted("sale", Number(row.id));
    return Promise.resolve();
  },
  invalidate: ["productions", "dashboard"],
  lookups: {
    key: "sales",
    load: async () => {
      const [batches, products, customers] = await Promise.all([
        rowsOf("production_stock", "*", (q) =>
          q
            .order("manufactured_on", { ascending: true })
            .order("production_id", { ascending: true }),
        ),
        rowsOf("products", "id,name,unit,price,qty,barcode,description,hsn_code,gst_rate,type"),
        rowsOf("customers", "id,name", (q) => q.eq("status", true).order("name")),
      ]);
      const pm = new Map(products.map((p) => [p.id, p]));
      return {
        customers: toOptions(customers, (r) => r.name),
        batches: batches.map((b) => ({
          value: String(b.production_id),
          label: `${b.batch_no ?? "No batch"} · ${pm.get(b.product_id)?.name} (${qty(b.available_qty)} units${packWeightLabel(b.available_qty, pm.get(b.product_id)?.qty, pm.get(b.product_id)?.unit) ? ` · ${packWeightLabel(b.available_qty, pm.get(b.product_id)?.qty, pm.get(b.product_id)?.unit)}` : ""} left)`,
          data: {
            ...b,
            price: pm.get(b.product_id)?.price,
            barcode: pm.get(b.product_id)?.barcode,
            product: pm.get(b.product_id),
          },
        })),
      };
    },
  },
  columns: [
    { label: "Date", render: (r) => r.sale_date ?? r.created_at?.slice(0, 10) },
    { label: "Invoice", render: (r) => <span className="num">{r.invoice_no ?? "—"}</span> },
    { label: "Customer", render: (r) => <span className="font-medium">{r.customer?.name}</span> },
    { label: "Product", render: (r) => r.product?.name },
    { label: "Batch", render: (r) => <span className="num">{r.batch?.batch_no ?? "—"}</span> },
    {
      label: "Qty / Weight",
      num: true,
      render: (r) =>
        `${qty(r.qty)} units${packWeightLabel(r.qty, r.product?.qty, r.product?.unit) ? ` · ${packWeightLabel(r.qty, r.product?.qty, r.product?.unit)}` : ""}`,
    },
    {
      label: "Returned",
      num: true,
      render: (r) =>
        `${qty(returnedQty(r))} units${packWeightLabel(returnedQty(r), r.product?.qty, r.product?.unit) ? ` · ${packWeightLabel(returnedQty(r), r.product?.qty, r.product?.unit)}` : ""}`,
    },
    {
      label: "Returnable",
      num: true,
      render: (r) => {
        const remaining = saleReturnable(r.qty, returnedQty(r));
        return `${qty(remaining)} units${packWeightLabel(remaining, r.product?.qty, r.product?.unit) ? ` · ${packWeightLabel(remaining, r.product?.qty, r.product?.unit)}` : ""}`;
      },
    },
    { label: "Rate", num: true, render: (r) => money(r.price) },
    { label: "Amount", num: true, render: (r) => money(Number(r.qty) * Number(r.price)) },
  ],
  defaults: { sale_date: new Date().toISOString().slice(0, 10) },
  fields: (lk, editing) => [
    {
      name: "customer_id",
      label: "Customer",
      type: "select",
      required: true,
      options: lk.customers ?? [],
    },
    {
      name: "production_id",
      label: "Production batch",
      type: "select",
      required: true,
      lockedOnEdit: true,
      options: (lk.batches ?? []).filter(
        (o: { data: { available_qty: number } }) => editing || Number(o.data.available_qty) > 0,
      ),
      onPick: (o, set, v) =>
        set({
          _available: o?.data?.available_qty,
          product_id: o?.data?.product_id,
          unit: o?.data?.unit,
          price: o?.data?.price ?? "",
          _weight_per_unit: o?.data?.product?.qty,
          _weight_unit: o?.data?.product?.unit,
        }),
      hint: (v) =>
        v._available != null
          ? `${qty(v._available)} units${packWeightLabel(v._available, v._weight_per_unit, v.unit) ? ` · ${packWeightLabel(v._available, v._weight_per_unit, v.unit)}` : ""} available in this batch`
          : null,
    },
    { name: "invoice_no", label: "Invoice no.", type: "text" },
    { name: "sale_date", label: "Sale date", type: "date" },
    {
      name: "qty",
      label: "Quantity (units)",
      type: "number",
      required: true,
      hint: (v) =>
        packWeightLabel(v.qty, v._weight_per_unit, v.unit)
          ? `Total weight: ${packWeightLabel(v.qty, v._weight_per_unit, v.unit)}`
          : null,
    },
    { name: "price", label: "Rate per unit", type: "number" },
    { name: "sales_name", label: "Sales person", type: "text" },
    { name: "description", label: "Notes", type: "textarea" },
  ],
  toForm: (r) => ({
    ...r,
    customer_id: String(r.customer_id),
    production_id: String(r.production_id),
    _weight_per_unit: r.product?.qty,
    _weight_unit: r.product?.unit,
  }),
  toRow: (v) => ({
    customer_id: id(v.customer_id),
    production_id: id(v.production_id),
    product_id: id(v.product_id),
    invoice_no: s(v.invoice_no),
    sale_date: s(v.sale_date),
    qty: n(v.qty),
    unit: s(v.unit),
    price: n(v.price) ?? 0,
    sales_name: s(v.sales_name),
    description: s(v.description),
    status: true,
  }),
  searchText: (r) =>
    `${r.invoice_no ?? ""} ${r.customer?.name ?? ""} ${r.product?.name ?? ""} ${r.batch?.batch_no ?? ""}`,
  exportRow: (r) => ({
    date: r.sale_date,
    invoice: r.invoice_no,
    customer: r.customer?.name,
    product: r.product?.name,
    batch: r.batch?.batch_no,
    qty: r.qty,
    returned: returnedQty(r),
    returnable: saleReturnable(r.qty, returnedQty(r)),
    unit: r.unit,
    rate: r.price,
    amount: Number(r.qty) * Number(r.price),
    total_weight: packWeightLabel(r.qty, r.product?.qty, r.product?.unit),
  }),
};

export const Route = createFileRoute("/_authenticated/sales")({
  head: () => pageHead("Sales", "Finished goods sold from production batches."),
  component: () => <CrudPage config={config} />,
});
