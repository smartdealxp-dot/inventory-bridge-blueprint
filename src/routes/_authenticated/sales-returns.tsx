import { createFileRoute } from "@tanstack/react-router";
import { CrudPage, id, n, s, type CrudConfig } from "@/components/crud-page";
import { money, packWeightLabel, qty, quantityLabel, saleReturnable } from "@/lib/stock";
import { pageHead } from "@/lib/meta";
import { rowsOf, sumBy, tableSource } from "@/lib/db";
import { assertTallyTransactionCanBeDeleted, syncTallyRecord } from "@/lib/tally-sync";

const config: CrudConfig = {
  transaction: {
    date: "created_at",
    quantity: "return_qty",
    selection: "sale_id",
    lookup: "sales",
    available: "left",
    weightPerUnit: "qty",
  },
  title: "Sales returns",
  description: "Finished goods returned by customers — they go back into the batch.",
  table: "sales_returns",
  source: tableSource(
    "sales_returns",
    "*, customer:customers(name), product:products(name,qty,unit,quantity_unit), batch:productions(batch_no)",
  ),
  noun: "Sales return",
  afterSave: (id) => syncTallyRecord("sales_return", id),
  beforeDelete: (row) => {
    assertTallyTransactionCanBeDeleted("sales_return", Number(row.id));
    return Promise.resolve();
  },
  invalidate: ["sales", "productions", "dashboard"],
  lookups: {
    key: "sales-returns",
    load: async () => {
      const sales = await rowsOf(
        "sales",
        "*, customer:customers(name), product:products(name,barcode,unit,quantity_unit,qty,description,hsn_code,gst_rate,type), batch:productions(batch_no), sales_returns(return_qty)",
        (q) => q.order("id", { ascending: false }),
      );
      return {
        sales: sales.map((x) => {
          const left = saleReturnable(x.qty, sumBy(x.sales_returns ?? [], "return_qty"));
          return {
            value: String(x.id),
            label: `${x.invoice_no ?? `Sale #${x.id}`} · ${x.customer?.name} · ${x.product?.name} (${quantityLabel(left, x.product?.quantity_unit)}${packWeightLabel(left, x.product?.qty, x.product?.unit) ? ` · ${packWeightLabel(left, x.product?.qty, x.product?.unit)}` : ""} returnable)`,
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
    {
      label: "Returned / Weight",
      num: true,
      render: (r) =>
        `${quantityLabel(r.return_qty, r.product?.quantity_unit)}${packWeightLabel(r.return_qty, r.product?.qty, r.product?.unit) ? ` · ${packWeightLabel(r.return_qty, r.product?.qty, r.product?.unit)}` : ""}`,
    },
    { label: "Rate", num: true, render: (r) => money(r.price) },
    { label: "Credit", num: true, render: (r) => money(Number(r.return_qty) * Number(r.price)) },
    { label: "Reason", render: (r) => r.description ?? "—" },
  ],
  fields: (lk, editing) => [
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
          unit: o?.data?.product?.quantity_unit ?? "Nos",
          price: o?.data?.price,
          _weight_per_unit: o?.data?.product?.qty,
          _weight_unit: o?.data?.product?.unit,
          _quantity_unit: o?.data?.product?.quantity_unit,
        }),
      hint: (v) =>
        v._available != null
          ? `${quantityLabel(v._available, v._quantity_unit)}${packWeightLabel(v._available, v._weight_per_unit, v._weight_unit) ? ` · ${packWeightLabel(v._available, v._weight_per_unit, v._weight_unit)}` : ""} can still be returned`
          : null,
    },
    {
      name: "return_qty",
      label: "Return quantity (Nos)",
      type: "number",
      required: true,
      min: 0.001,
      hint: (v) =>
        packWeightLabel(v.return_qty, v._weight_per_unit, v._weight_unit)
          ? `Total weight: ${packWeightLabel(v.return_qty, v._weight_per_unit, v._weight_unit)}`
          : null,
    },
    { name: "price", label: "Rate per unit", type: "number" },
    { name: "description", label: "Reason", type: "textarea" },
  ],
  toForm: (r) => ({
    ...r,
    sale_id: String(r.sale_id),
    unit: r.product?.quantity_unit ?? "Nos",
    _weight_per_unit: r.product?.qty,
    _quantity_unit: r.product?.quantity_unit,
  }),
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
    total_weight: packWeightLabel(r.return_qty, r.product?.qty, r.product?.unit),
    quantity_unit: r.product?.quantity_unit ?? "Nos",
    reason: r.description,
  }),
};

export const Route = createFileRoute("/_authenticated/sales-returns")({
  head: () => pageHead("Sales returns", "Finished goods returned by customers."),
  component: () => <CrudPage config={config} />,
});
