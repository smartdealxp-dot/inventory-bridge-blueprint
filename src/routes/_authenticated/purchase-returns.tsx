/* eslint-disable @typescript-eslint/no-explicit-any */
import { createFileRoute } from "@tanstack/react-router";
import { CrudPage, id, n, s, str, type CrudConfig } from "@/components/crud-page";
import { loadPurchaseLots, nameOf } from "@/lib/lookups";
import { money, qty } from "@/lib/stock";
import { pageHead } from "@/lib/meta";

const config: CrudConfig = {
  title: "Purchase returns",
  description: "Material sent back to suppliers against a purchase lot.",
  table: "purchase_returns",
  select: "*, product:products(name), supplier:suppliers(name)",
  noun: "Return",
  lookups: { key: "lots", load: loadPurchaseLots },
  invalidate: ["purchases"],
  columns: [
    { label: "Date", render: (r) => <span className="num">{r.created_at?.slice(0, 10)}</span> },
    { label: "Product", render: (r) => <span className="font-medium">{r.product?.name}</span> },
    { label: "Supplier", render: (r) => r.supplier?.name },
    { label: "Invoice", render: (r) => r.invoice_no ?? "—" },
    { label: "Batch", render: (r) => <span className="num">{r.batch_no ?? "—"}</span> },
    { label: "Returned", num: true, render: (r) => `${qty(r.return_qty)} ${r.unit ?? ""}` },
    { label: "Price", num: true, render: (r) => money(r.price) },
    { label: "Reason", render: (r) => r.description ?? "—" },
  ],
  toForm: (r) => ({ ...r, purchase_id: str(r.purchase_id) }),
  fields: (lk) => {
    const lots = (lk.lots ?? []) as any[];
    const options = lots
      .filter((l) => Number(l.available_qty) > 0)
      .map((l) => ({
        value: String(l.purchase_id),
        label: `${nameOf(lk.products, l.product_id)} · ${nameOf(lk.suppliers, l.supplier_id)} · batch ${l.batch_no ?? "—"} · ${qty(l.available_qty)} left`,
        data: l,
      }));
    return [
      {
        name: "purchase_id",
        label: "Purchase lot",
        type: "select",
        required: true,
        wide: true,
        lockedOnEdit: true,
        options,
        onPick: (o, set) =>
          o?.data &&
          set({
            invoice_no: o.data.invoice_no ?? "",
            batch_no: o.data.batch_no ?? "",
            unit: o.data.unit ?? "",
            price: o.data.price ?? "",
          }),
      },
      {
        name: "return_qty",
        label: "Return qty",
        type: "number",
        required: true,
        hint: (v) => {
          const l = lots.find((x) => String(x.purchase_id) === String(v.purchase_id));
          return l ? `${qty(l.available_qty)} available in this lot` : "";
        },
      },
      { name: "unit", label: "Unit", type: "text" },
      { name: "invoice_no", label: "Invoice no.", type: "text" },
      { name: "batch_no", label: "Batch no.", type: "text" },
      { name: "price", label: "Unit price", type: "number" },
      { name: "description", label: "Reason", type: "textarea" },
    ];
  },
  toRow: (v, lk) => {
    const lot = (lk.lots ?? []).find((x: { purchase_id: number }) => String(x.purchase_id) === String(v.purchase_id));
    return {
      purchase_id: id(v.purchase_id),
      product_id: lot?.product_id ?? v.product_id,
      supplier_id: lot?.supplier_id ?? v.supplier_id,
      return_qty: n(v.return_qty),
      unit: s(v.unit),
      invoice_no: s(v.invoice_no),
      batch_no: s(v.batch_no),
      price: n(v.price) ?? 0,
      description: s(v.description),
      updated_at: new Date().toISOString(),
    };
  },
  searchText: (r) => `${r.product?.name} ${r.supplier?.name} ${r.invoice_no ?? ""} ${r.batch_no ?? ""}`,
  exportRow: (r) => ({
    date: r.created_at?.slice(0, 10),
    product: r.product?.name,
    supplier: r.supplier?.name,
    invoice: r.invoice_no,
    batch: r.batch_no,
    qty: r.return_qty,
    unit: r.unit,
    price: r.price,
    reason: r.description,
  }),
};

export const Route = createFileRoute("/_authenticated/purchase-returns")({
  head: () => pageHead("Purchase returns", "Return material to suppliers against a purchase lot."),
  component: () => <CrudPage config={config} />,
});
