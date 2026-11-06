import { createFileRoute } from "@tanstack/react-router";
import { CrudPage, id, n, s, str, type CrudConfig } from "@/components/crud-page";
import { loadBatches, nameOf } from "@/lib/lookups";
import { money, qty, saleReturnable } from "@/lib/stock";
import { pageHead } from "@/lib/meta";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type R = any;

function returnableFor(lk: { sales?: R[]; returns?: R[] }, saleId: string) {
  const sale = (lk.sales ?? []).find((x) => String(x.id) === saleId);
  if (!sale) return null;
  const done = (lk.returns ?? [])
    .filter((x) => String(x.sale_id) === saleId)
    .reduce((a, x) => a + Number(x.return_qty), 0);
  return { sale, left: saleReturnable(sale.qty, done) };
}

const config: CrudConfig = {
  title: "Sales returns",
  description: "Finished goods returned by customers — added back to batch stock.",
  table: "sales_returns",
  select: "*, product:products(name), customer:customers(name)",
  noun: "Return",
  lookups: { key: "batches", load: loadBatches },
  invalidate: ["sales"],
  columns: [
    { label: "Date", render: (r) => <span className="num">{r.created_at?.slice(0, 10)}</span> },
    { label: "Invoice", render: (r) => r.invoice_no ?? "—" },
    { label: "Customer", render: (r) => r.customer?.name },
    { label: "Product", render: (r) => <span className="font-medium">{r.product?.name}</span> },
    { label: "Returned", num: true, render: (r) => `${qty(r.return_qty)} ${r.unit ?? ""}` },
    { label: "Price", num: true, render: (r) => money(r.price) },
    { label: "Reason", render: (r) => r.description ?? "—" },
  ],
  toForm: (r) => ({ ...r, sale_id: str(r.sale_id) }),
  fields: (lk) => {
    const options = ((lk.sales ?? []) as R[])
      .map((sl) => ({ sl, info: returnableFor(lk, String(sl.id)) }))
      .filter((x) => (x.info?.left ?? 0) > 0)
      .map(({ sl, info }) => ({
        value: String(sl.id),
        label: `${sl.invoice_no ?? "Sale #" + sl.id} · ${nameOf(lk.customers, sl.customer_id)} · ${nameOf(lk.products, sl.product_id)} · ${qty(info!.left)} returnable`,
        data: sl,
      }));
    return [
      {
        name: "sale_id",
        label: "Sale",
        type: "select",
        required: true,
        wide: true,
        lockedOnEdit: true,
        options,
        onPick: (o, set) =>
          o?.data && set({ invoice_no: o.data.invoice_no ?? "", unit: o.data.unit ?? "", price: o.data.price ?? "" }),
      },
      {
        name: "return_qty",
        label: "Return qty",
        type: "number",
        required: true,
        hint: (v) => {
          const info = v.sale_id ? returnableFor(lk, String(v.sale_id)) : null;
          return info ? `${qty(info.left)} can still be returned` : "";
        },
      },
      { name: "unit", label: "Unit", type: "text" },
      { name: "price", label: "Unit price", type: "number" },
      { name: "invoice_no", label: "Invoice no.", type: "text" },
      { name: "description", label: "Reason", type: "textarea" },
    ];
  },
  toRow: (v, lk) => {
    const sale = (lk.sales ?? []).find((x: R) => String(x.id) === String(v.sale_id));
    return {
      sale_id: id(v.sale_id),
      customer_id: sale?.customer_id ?? v.customer_id,
      production_id: sale?.production_id ?? v.production_id,
      product_id: sale?.product_id ?? v.product_id,
      sales_name: sale?.sales_name ?? v.sales_name ?? null,
      return_qty: n(v.return_qty),
      unit: s(v.unit),
      price: n(v.price) ?? 0,
      invoice_no: s(v.invoice_no),
      description: s(v.description),
      updated_at: new Date().toISOString(),
    };
  },
  searchText: (r) => `${r.product?.name} ${r.customer?.name} ${r.invoice_no ?? ""}`,
  exportRow: (r) => ({
    date: r.created_at?.slice(0, 10),
    invoice: r.invoice_no,
    customer: r.customer?.name,
    product: r.product?.name,
    qty: r.return_qty,
    unit: r.unit,
    price: r.price,
    reason: r.description,
  }),
};

export const Route = createFileRoute("/_authenticated/sales-returns")({
  head: () => pageHead("Sales returns", "Record finished goods returned by customers."),
  component: () => <CrudPage config={config} />,
});
