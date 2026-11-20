import { createFileRoute } from "@tanstack/react-router";
import { CrudPage, id, n, s, type CrudConfig } from "@/components/crud-page";
import { money, qty } from "@/lib/stock";
import { pageHead } from "@/lib/meta";
import { rowsOf, tableSource } from "@/lib/db";

const config: CrudConfig = {
  title: "Purchase returns",
  description: "Raw material sent back to the supplier from a purchase lot.",
  table: "purchase_returns",
  source: tableSource("purchase_returns", "*, supplier:suppliers(name), product:products(name)"),
  noun: "Purchase return",
  invalidate: ["purchases", "dashboard"],
  lookups: {
    key: "purchase-returns",
    load: async () => {
      const [lots, products, suppliers] = await Promise.all([
        rowsOf("purchase_stock", "*", (q) => q.order("purchase_id", { ascending: false })),
        rowsOf("products", "id,name,barcode"),
        rowsOf("suppliers", "id,name"),
      ]);
      const pn = new Map(products.map((p) => [p.id, p.name]));
      const pb = new Map(products.map((p) => [p.id, p.barcode]));
      const sn = new Map(suppliers.map((p) => [p.id, p.name]));
      return {
        lots: lots.map((l) => ({
          value: String(l.purchase_id),
          label: `${l.batch_no ?? "No lot"} · ${pn.get(l.product_id)} · ${sn.get(l.supplier_id)} (${qty(l.available_qty)} left)`,
          data: { ...l, barcode: pb.get(l.product_id) },
        })),
      };
    },
  },
  columns: [
    { label: "Date", render: (r) => r.created_at?.slice(0, 10) },
    { label: "Lot", render: (r) => <span className="num">{r.batch_no ?? "—"}</span> },
    { label: "Material", render: (r) => <span className="font-medium">{r.product?.name}</span> },
    { label: "Supplier", render: (r) => r.supplier?.name },
    { label: "Invoice", render: (r) => r.invoice_no ?? "—" },
    { label: "Returned", num: true, render: (r) => `${qty(r.return_qty)} ${r.unit ?? ""}` },
    { label: "Rate", num: true, render: (r) => money(r.price) },
    { label: "Credit", num: true, render: (r) => money(Number(r.return_qty) * Number(r.price)) },
    { label: "Reason", render: (r) => r.description ?? "—" },
  ],
  fields: (lk, editing) => [
    {
      name: "scan_lot",
      label: "Purchase lot",
      type: "scan",
      wide: true,
      lockedOnEdit: true,
      options: (lk.lots ?? []).filter(
        (o: { data: { available_qty: number } }) => editing || Number(o.data.available_qty) > 0,
      ),
      onPick: (o, set) => {
        if (!o) return;
        set({
          purchase_id: o.value,
          _available: o.data?.available_qty,
          product_id: o.data?.product_id,
          supplier_id: o.data?.supplier_id,
          batch_no: o.data?.batch_no,
          invoice_no: o.data?.invoice_no,
          unit: o.data?.unit,
          price: o.data?.price,
        });
      },
    },
    {
      name: "purchase_id",
      label: "Purchase lot",
      type: "select",
      required: true,
      wide: true,
      lockedOnEdit: true,
      options: (lk.lots ?? []).filter(
        (o: { data: { available_qty: number } }) => editing || Number(o.data.available_qty) > 0,
      ),
      onPick: (o, set) =>
        set({
          _available: o?.data?.available_qty,
          product_id: o?.data?.product_id,
          supplier_id: o?.data?.supplier_id,
          batch_no: o?.data?.batch_no,
          invoice_no: o?.data?.invoice_no,
          unit: o?.data?.unit,
          price: o?.data?.price,
        }),
      hint: (v) =>
        v._available != null ? `${qty(v._available)} ${v.unit ?? ""} available in this lot` : null,
    },
    {
      name: "return_qty",
      label: "Return quantity",
      type: "number",
      required: true,
      min: 0.001,
      ...(!editing ? { max: (v: Record<string, unknown>) => Number(v["_available"] ?? 0) } : {}),
    },
    { name: "price", label: "Rate per unit", type: "number" },
    { name: "description", label: "Reason", type: "textarea" },
  ],
  toForm: (r) => ({ ...r, purchase_id: String(r.purchase_id) }),
  toRow: (v) => ({
    purchase_id: id(v.purchase_id),
    product_id: id(v.product_id),
    supplier_id: id(v.supplier_id),
    batch_no: s(v.batch_no),
    invoice_no: s(v.invoice_no),
    unit: s(v.unit),
    return_qty: n(v.return_qty),
    price: n(v.price) ?? 0,
    description: s(v.description),
  }),
  searchText: (r) =>
    `${r.batch_no ?? ""} ${r.invoice_no ?? ""} ${r.product?.name ?? ""} ${r.supplier?.name ?? ""}`,
  exportRow: (r) => ({
    date: r.created_at?.slice(0, 10),
    lot: r.batch_no,
    material: r.product?.name,
    supplier: r.supplier?.name,
    invoice: r.invoice_no,
    qty: r.return_qty,
    unit: r.unit,
    rate: r.price,
    credit: Number(r.return_qty) * Number(r.price),
    reason: r.description,
  }),
};

export const Route = createFileRoute("/_authenticated/purchase-returns")({
  head: () => pageHead("Purchase returns", "Raw material returned to suppliers."),
  component: () => <CrudPage config={config} />,
});
