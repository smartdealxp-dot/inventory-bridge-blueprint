import { createFileRoute } from "@tanstack/react-router";
import { CrudPage, id, n, s, type CrudConfig } from "@/components/crud-page";
import { money, qty, saleReturnable } from "@/lib/stock";
import { pageHead } from "@/lib/meta";
import { rowsOf, sumBy, tableSource } from "@/lib/db";

const config: CrudConfig = {
  title: "Sales returns",
  description: "Finished goods returned by customers — they go back into the batch.",
  table: "sales_returns",
  source: tableSource(
    "sales_returns",
    "*, customer:customers(name), product:products(name), batch:productions(batch_no)",
  ),
  noun: "Sales return",
  invalidate: ["sales", "productions", "dashboard"],
  lookups: {
    key: "sales-returns",
    load: async () => {
      const sales = await rowsOf(
        "sales",
        "*, customer:customers(name), product:products(name,barcode), sales_returns(return_qty)",
        (q) => q.order("id", { ascending: false }),
      );
      return {
        sales: sales.map((x) => {
          const left = saleReturnable(x.qty, sumBy(x.sales_returns ?? [], "return_qty"));
          return {
            value: String(x.id),
            label: `${x.invoice_no ?? `Sale #${x.id}`} · ${x.customer?.name} · ${x.product?.name} (${qty(left)} returnable)`,
            data: { ...x, left, barcode: x.product?.barcode },
          };
        }),
      };
    },
  },
  columns: [
    { label: "Date", render: (r) => r.created_at?.slice(0, 10) },
    { label: "Invoice", render: (r) => <span className="num">{r.invoice_no ?? "—"}</span> },
    { label: "Customer", render: (r) => <span className="font-medium">{r.customer?.name}</span> },
    { label: "Product", render: (r) => r.product?.name },
    { label: "Batch", render: (r) => <span className="num">{r.batch?.batch_no ?? "—"}</span> },
    { label: "Returned", num: true, render: (r) => `${qty(r.return_qty)} ${r.unit ?? ""}` },
    { label: "Rate", num: true, render: (r) => money(r.price) },
    { label: "Credit", num: true, render: (r) => money(Number(r.return_qty) * Number(r.price)) },
    { label: "Reason", render: (r) => r.description ?? "—" },
  ],
  fields: (lk, editing) => [
    {
      name: "scan_sale",
      label: "Sale",
      type: "scan",
      wide: true,
      lockedOnEdit: true,
      options: (lk.sales ?? []).filter(
        (o: { data: { left: number } }) => editing || o.data.left > 0,
      ),
      onPick: (o, set) => {
        if (!o) return;
        set({
          sale_id: o.value,
          _available: o.data?.left,
          customer_id: o.data?.customer_id,
          production_id: o.data?.production_id,
          product_id: o.data?.product_id,
          sales_name: o.data?.sales_name,
          invoice_no: o.data?.invoice_no,
          unit: o.data?.unit,
          price: o.data?.price,
        });
      },
    },
    {
      name: "sale_id",
      label: "Sale",
      type: "select",
      required: true,
      wide: true,
      lockedOnEdit: true,
      options: (lk.sales ?? []).filter(
        (o: { data: { left: number } }) => editing || o.data.left > 0,
      ),
      onPick: (o, set) =>
        set({
          _available: o?.data?.left,
          customer_id: o?.data?.customer_id,
          production_id: o?.data?.production_id,
          product_id: o?.data?.product_id,
          sales_name: o?.data?.sales_name,
          invoice_no: o?.data?.invoice_no,
          unit: o?.data?.unit,
          price: o?.data?.price,
        }),
      hint: (v) =>
        v._available != null ? `${qty(v._available)} ${v.unit ?? ""} can still be returned` : null,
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
  toForm: (r) => ({ ...r, sale_id: String(r.sale_id) }),
  toRow: (v) => ({
    sale_id: id(v.sale_id),
    customer_id: id(v.customer_id),
    production_id: id(v.production_id),
    product_id: id(v.product_id),
    sales_name: s(v.sales_name),
    invoice_no: s(v.invoice_no),
    unit: s(v.unit),
    return_qty: n(v.return_qty),
    price: n(v.price) ?? 0,
    description: s(v.description),
    status: true,
  }),
  searchText: (r) => `${r.invoice_no ?? ""} ${r.customer?.name ?? ""} ${r.product?.name ?? ""}`,
  exportRow: (r) => ({
    date: r.created_at?.slice(0, 10),
    invoice: r.invoice_no,
    customer: r.customer?.name,
    product: r.product?.name,
    batch: r.batch?.batch_no,
    qty: r.return_qty,
    unit: r.unit,
    rate: r.price,
    credit: Number(r.return_qty) * Number(r.price),
    reason: r.description,
  }),
};

export const Route = createFileRoute("/_authenticated/sales-returns")({
  head: () => pageHead("Sales returns", "Finished goods returned by customers."),
  component: () => <CrudPage config={config} />,
});
