import { createFileRoute } from "@tanstack/react-router";
import { CrudPage, id, n, s, str, type CrudConfig } from "@/components/crud-page";
import { loadMasters, opts } from "@/lib/lookups";
import { money, qty } from "@/lib/stock";
import { pageHead } from "@/lib/meta";

const config: CrudConfig = {
  title: "Purchases",
  description: "Raw material lots received from suppliers.",
  table: "purchases",
  select: "*, product:products(name), supplier:suppliers(name)",
  noun: "Purchase",
  lookups: { key: "masters", load: loadMasters },
  invalidate: ["purchase_stock"],
  columns: [
    { label: "Date", render: (r) => <span className="num">{r.purchase_date ?? "—"}</span> },
    { label: "Product", render: (r) => <span className="font-medium">{r.product?.name}</span> },
    { label: "Supplier", render: (r) => r.supplier?.name },
    { label: "Invoice", render: (r) => r.invoice_no ?? "—" },
    { label: "Batch", render: (r) => <span className="num">{r.batch_no ?? "—"}</span> },
    { label: "Qty", num: true, render: (r) => `${qty(r.qty)} ${r.unit ?? ""}` },
    { label: "Price", num: true, render: (r) => money(r.price) },
    { label: "Expiry", render: (r) => <span className="num">{r.expiry_date ?? "—"}</span> },
  ],
  defaults: { purchase_date: new Date().toISOString().slice(0, 10) },
  toForm: (r) => ({ ...r, product_id: str(r.product_id), supplier_id: str(r.supplier_id) }),
  fields: (lk) => [
    {
      name: "product_id",
      label: "Raw material",
      type: "select",
      required: true,
      lockedOnEdit: true,
      options: opts((lk.products ?? []).filter((p: { type: string }) => p.type === "purchase"), (p) => p.name),
      onPick: (o, set) => o?.data && set({ unit: o.data.unit ?? "", price: o.data.price ?? "" }),
    },
    {
      name: "supplier_id",
      label: "Supplier",
      type: "select",
      required: true,
      lockedOnEdit: true,
      options: opts(lk.suppliers ?? [], (p) => p.name),
    },
    { name: "invoice_no", label: "Invoice no.", type: "text" },
    { name: "batch_no", label: "Batch no.", type: "text" },
    { name: "qty", label: "Quantity", type: "number", required: true },
    { name: "unit", label: "Unit", type: "text" },
    { name: "price", label: "Unit price", type: "number" },
    { name: "purchase_order", label: "Purchase order", type: "text" },
    { name: "purchase_date", label: "Purchase date", type: "date" },
    { name: "expiry_date", label: "Expiry date", type: "date" },
    { name: "description", label: "Notes", type: "textarea" },
  ],
  toRow: (v) => ({
    product_id: id(v.product_id),
    supplier_id: id(v.supplier_id),
    invoice_no: s(v.invoice_no),
    batch_no: s(v.batch_no),
    qty: n(v.qty),
    unit: s(v.unit),
    price: n(v.price) ?? 0,
    purchase_order: s(v.purchase_order),
    purchase_date: s(v.purchase_date),
    expiry_date: s(v.expiry_date),
    description: s(v.description),
  }),
  searchText: (r) => `${r.product?.name} ${r.supplier?.name} ${r.invoice_no ?? ""} ${r.batch_no ?? ""}`,
  exportRow: (r) => ({
    date: r.purchase_date,
    product: r.product?.name,
    supplier: r.supplier?.name,
    invoice: r.invoice_no,
    batch: r.batch_no,
    qty: r.qty,
    unit: r.unit,
    price: r.price,
    expiry: r.expiry_date,
  }),
};

export const Route = createFileRoute("/_authenticated/purchases")({
  head: () => pageHead("Purchases", "Record raw material lots received from suppliers."),
  component: () => <CrudPage config={config} />,
});
