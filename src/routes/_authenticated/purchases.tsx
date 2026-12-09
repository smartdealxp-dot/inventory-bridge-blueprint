import { createFileRoute } from "@tanstack/react-router";
import { CrudPage, id, n, s, type CrudConfig } from "@/components/crud-page";
import { ExpiryBadge } from "@/components/expiry-badge";
import { LabelProductDialog } from "@/components/label-product-dialog";
import { money, qty } from "@/lib/stock";
import { pageHead } from "@/lib/meta";
import { rowsOf, tableSource, toOptions } from "@/lib/db";
import { assertTallyTransactionCanBeDeleted, syncTallyRecord } from "@/lib/tally-sync";

async function list() {
  const [rows, stock] = await Promise.all([
    rowsOf("purchases", "*, supplier:suppliers(name), product:products(name)", (q) =>
      q.order("id", { ascending: false }),
    ),
    rowsOf("purchase_stock", "purchase_id, available_qty, used_qty, returned_qty"),
  ]);
  const by = new Map(stock.map((x) => [x.purchase_id, x]));
  return rows.map((r) => ({ ...r, stock: by.get(r.id) }));
}

const config: CrudConfig = {
  transaction: {
    date: "purchase_date",
    quantity: "qty",
    selection: "product_id",
    lookup: "products",
  },
  title: "Purchases",
  description: "Raw material received from suppliers, recorded lot by lot.",
  table: "purchases",
  source: tableSource("purchases", "*", list),
  noun: "Purchase",
  afterSave: (id) => syncTallyRecord("purchase", id),
  beforeDelete: (row) => {
    assertTallyTransactionCanBeDeleted("purchase", Number(row.id));
    return Promise.resolve();
  },
  scanMiss: (barcode, onAdded, onClose) => (
    <LabelProductDialog
      key={barcode}
      autoOpen
      initialType="purchase"
      initialBarcode={barcode}
      onAdded={(_, product) => {
        if (product) onAdded(product);
      }}
      onClose={onClose}
    />
  ),
  invalidate: ["dashboard"],
  lookups: {
    key: "purchases",
    load: async () => ({
      suppliers: toOptions(
        await rowsOf("suppliers", "id,name", (q) => q.eq("status", true).order("name")),
        (r) => r.name,
      ),
      products: toOptions(
        await rowsOf(
          "products",
          "id,name,unit,price,qty,barcode,description,hsn_code,gst_rate,type",
          (q) => q.eq("type", "purchase").eq("status", true).order("name"),
        ),
        (r) => r.name,
      ),
    }),
  },
  columns: [
    { label: "Date", render: (r) => r.purchase_date ?? r.created_at?.slice(0, 10) },
    { label: "Lot / batch", render: (r) => <span className="num">{r.batch_no ?? "—"}</span> },
    { label: "Material", render: (r) => <span className="font-medium">{r.product?.name}</span> },
    { label: "Supplier", render: (r) => r.supplier?.name },
    { label: "Invoice", render: (r) => r.invoice_no ?? "—" },
    { label: "Qty", num: true, render: (r) => `${qty(r.qty)} ${r.unit ?? ""}` },
    { label: "Available", num: true, render: (r) => qty(r.stock?.available_qty) },
    { label: "Rate", num: true, render: (r) => money(r.price) },
    { label: "Expiry", render: (r) => <ExpiryBadge date={r.expiry_date} /> },
  ],
  defaults: { status: true, purchase_date: new Date().toISOString().slice(0, 10) },
  fields: (lk) => [
    {
      name: "supplier_id",
      label: "Supplier",
      type: "select",
      required: true,
      options: lk.suppliers ?? [],
    },
    {
      name: "product_id",
      label: "Raw material",
      type: "select",
      required: true,
      options: lk.products ?? [],
      onPick: (o, set, v) => set({ unit: o?.data?.unit ?? "", price: o?.data?.price ?? "" }),
    },
    { name: "batch_no", label: "Lot / batch no.", type: "text", required: true },
    { name: "invoice_no", label: "Supplier invoice no.", type: "text" },
    { name: "purchase_order", label: "Purchase order no.", type: "text" },
    { name: "purchase_date", label: "Purchase date", type: "date" },
    { name: "qty", label: "Quantity", type: "number", required: true },
    { name: "unit", label: "Unit", type: "text" },
    { name: "price", label: "Rate per unit", type: "number" },
    { name: "expiry_date", label: "Expiry date", type: "date" },
    { name: "description", label: "Notes", type: "textarea" },
  ],
  toForm: (r) => ({ ...r, supplier_id: String(r.supplier_id), product_id: String(r.product_id) }),
  toRow: (v) => ({
    supplier_id: id(v.supplier_id),
    product_id: id(v.product_id),
    batch_no: s(v.batch_no),
    invoice_no: s(v.invoice_no),
    purchase_order: s(v.purchase_order),
    purchase_date: s(v.purchase_date),
    expiry_date: s(v.expiry_date),
    qty: n(v.qty),
    unit: s(v.unit),
    price: n(v.price) ?? 0,
    description: s(v.description),
    status: true,
  }),
  searchText: (r) =>
    `${r.batch_no ?? ""} ${r.invoice_no ?? ""} ${r.product?.name ?? ""} ${r.supplier?.name ?? ""}`,
  exportRow: (r) => ({
    date: r.purchase_date,
    batch: r.batch_no,
    material: r.product?.name,
    supplier: r.supplier?.name,
    invoice: r.invoice_no,
    po: r.purchase_order,
    qty: r.qty,
    unit: r.unit,
    available: r.stock?.available_qty,
    rate: r.price,
    expiry: r.expiry_date,
  }),
};

export const Route = createFileRoute("/_authenticated/purchases")({
  head: () => pageHead("Purchases", "Raw material lots received from suppliers."),
  component: () => <CrudPage config={config} />,
});
