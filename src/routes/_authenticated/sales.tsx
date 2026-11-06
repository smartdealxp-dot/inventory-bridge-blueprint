/* eslint-disable @typescript-eslint/no-explicit-any */
import { createFileRoute } from "@tanstack/react-router";
import { CrudPage, id, n, s, str, type CrudConfig } from "@/components/crud-page";
import { loadBatches, nameOf } from "@/lib/lookups";
import { money, qty } from "@/lib/stock";
import { pageHead } from "@/lib/meta";

const config: CrudConfig = {
  title: "Sales",
  description: "Finished goods sold to customers from production batches.",
  table: "sales",
  select: "*, product:products(name), customer:customers(name), production:productions(batch_no)",
  noun: "Sale",
  lookups: { key: "batches", load: loadBatches },
  invalidate: ["productions"],
  columns: [
    { label: "Date", render: (r) => <span className="num">{r.sale_date ?? "—"}</span> },
    { label: "Invoice", render: (r) => r.invoice_no ?? "—" },
    { label: "Customer", render: (r) => r.customer?.name },
    { label: "Product", render: (r) => <span className="font-medium">{r.product?.name}</span> },
    { label: "Sales name", render: (r) => r.sales_name ?? "—" },
    { label: "Batch", render: (r) => <span className="num">{r.production?.batch_no ?? "—"}</span> },
    { label: "Qty", num: true, render: (r) => `${qty(r.qty)} ${r.unit ?? ""}` },
    { label: "Price", num: true, render: (r) => money(r.price) },
    { label: "Value", num: true, render: (r) => money(Number(r.qty) * Number(r.price)) },
  ],
  defaults: { sale_date: new Date().toISOString().slice(0, 10), status: true },
  toForm: (r) => ({ ...r, production_id: str(r.production_id), customer_id: str(r.customer_id) }),
  fields: (lk, editing) => {
    const batches = (lk.batches ?? []) as any[];
    const options = batches
      .filter((b) => Number(b.available_qty) > 0 || (editing && editing.production_id === b.production_id))
      .map((b) => ({
        value: String(b.production_id),
        label: `${nameOf(lk.products, b.product_id)} · batch ${b.batch_no ?? b.production_id} · ${qty(b.available_qty)} left`,
        data: b,
      }));
    return [
      {
        name: "production_id",
        label: "Production batch",
        type: "select",
        required: true,
        wide: true,
        lockedOnEdit: true,
        options,
        onPick: (o, set) => o?.data && set({ unit: o.data.unit ?? "" }),
      },
      {
        name: "customer_id",
        label: "Customer",
        type: "select",
        required: true,
        lockedOnEdit: true,
        options: (lk.customers ?? []).map((c: { id: number; name: string }) => ({ value: String(c.id), label: c.name })),
      },
      { name: "sales_name", label: "Sales name", type: "text" },
      {
        name: "qty",
        label: "Quantity",
        type: "number",
        required: true,
        hint: (v) => {
          const b = batches.find((x) => String(x.production_id) === String(v.production_id));
          return b ? `${qty(b.available_qty)} available in this batch` : "";
        },
      },
      { name: "unit", label: "Unit", type: "text" },
      { name: "price", label: "Unit price", type: "number" },
      { name: "invoice_no", label: "Invoice no.", type: "text" },
      { name: "sale_date", label: "Sale date", type: "date" },
      { name: "description", label: "Notes", type: "textarea" },
    ];
  },
  toRow: (v, lk) => {
    const b = (lk.batches ?? []).find((x: { production_id: number }) => String(x.production_id) === String(v.production_id));
    return {
      production_id: id(v.production_id),
      product_id: b?.product_id ?? v.product_id,
      customer_id: id(v.customer_id),
      sales_name: s(v.sales_name),
      qty: n(v.qty),
      unit: s(v.unit),
      price: n(v.price) ?? 0,
      invoice_no: s(v.invoice_no),
      sale_date: s(v.sale_date),
      description: s(v.description),
    };
  },
  searchText: (r) => `${r.product?.name} ${r.customer?.name} ${r.invoice_no ?? ""} ${r.sales_name ?? ""}`,
  exportRow: (r) => ({
    date: r.sale_date,
    invoice: r.invoice_no,
    customer: r.customer?.name,
    product: r.product?.name,
    sales_name: r.sales_name,
    batch: r.production?.batch_no,
    qty: r.qty,
    unit: r.unit,
    price: r.price,
    value: Number(r.qty) * Number(r.price),
  }),
};

export const Route = createFileRoute("/_authenticated/sales")({
  head: () => pageHead("Sales", "Sell finished goods from production batches."),
  component: () => <CrudPage config={config} />,
});
