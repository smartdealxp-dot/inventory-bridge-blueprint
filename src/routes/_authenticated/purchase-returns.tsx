import { createFileRoute } from "@tanstack/react-router";
import { CrudPage, id, n, s, type CrudConfig } from "@/components/crud-page";
import { money, packWeightLabel, qty, quantityLabel } from "@/lib/stock";
import { pageHead } from "@/lib/meta";
import { rowsOf, tableSource } from "@/lib/db";
import { assertTallyTransactionCanBeDeleted, syncTallyRecord } from "@/lib/tally-sync";

const config: CrudConfig = {
  transaction: {
    date: "created_at",
    quantity: "return_qty",
    selection: "purchase_id",
    lookup: "lots",
    available: "available_qty",
    weightPerUnit: "qty",
  },
  title: "Purchase returns",
  description: "Raw material sent back to the supplier from a purchase lot.",
  table: "purchase_returns",
  source: tableSource(
    "purchase_returns",
    "*, supplier:suppliers(name), product:products(name,qty,unit,quantity_unit)",
  ),
  adminOnlyDelete: true,
  noun: "Purchase return",
  afterSave: (id) => syncTallyRecord("purchase_return", id),
  beforeDelete: (row) => {
    assertTallyTransactionCanBeDeleted("purchase_return", Number(row.id));
    return Promise.resolve();
  },
  invalidate: ["purchases", "dashboard"],
  lookups: {
    key: "purchase-returns",
    load: async () => {
      const [lots, products, suppliers] = await Promise.all([
        rowsOf("purchase_stock", "*", (q) => q.order("purchase_id", { ascending: false })),
        rowsOf(
          "products",
          "id,name,unit,quantity_unit,price,qty,barcode,description,hsn_code,gst_rate,type",
        ),
        rowsOf("suppliers", "id,name"),
      ]);
      const pm = new Map(products.map((p) => [p.id, p]));
      const sn = new Map(suppliers.map((p) => [p.id, p.name]));
      return {
        lots: lots.map((l) => ({
          value: String(l.purchase_id),
          label: `${l.batch_no ?? "No lot"} · ${pm.get(l.product_id)?.name} · ${sn.get(l.supplier_id)} (${quantityLabel(l.available_qty, pm.get(l.product_id)?.quantity_unit)}${packWeightLabel(l.available_qty, pm.get(l.product_id)?.qty, pm.get(l.product_id)?.unit) ? ` · ${packWeightLabel(l.available_qty, pm.get(l.product_id)?.qty, pm.get(l.product_id)?.unit)}` : ""} left)`,
          data: {
            ...l,
            barcode: pm.get(l.product_id)?.barcode,
            product: pm.get(l.product_id),
            supplier_name: sn.get(l.supplier_id),
          },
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
          unit: o?.data?.product?.quantity_unit ?? "Nos",
          price: o?.data?.price,
          _weight_per_unit: o?.data?.product?.qty,
          _weight_unit: o?.data?.product?.unit,
          _quantity_unit: o?.data?.product?.quantity_unit,
        }),
      hint: (v) =>
        v._available != null
          ? `${quantityLabel(v._available, v._quantity_unit)}${packWeightLabel(v._available, v._weight_per_unit, v._weight_unit) ? ` · ${packWeightLabel(v._available, v._weight_per_unit, v._weight_unit)}` : ""} available in this lot`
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
    purchase_id: String(r.purchase_id),
    unit: r.product?.quantity_unit ?? "Nos",
    _weight_per_unit: r.product?.qty,
    _quantity_unit: r.product?.quantity_unit,
  }),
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
    total_weight: packWeightLabel(r.return_qty, r.product?.qty, r.product?.unit),
    quantity_unit: r.product?.quantity_unit ?? "Nos",
    reason: r.description,
  }),
};

export const Route = createFileRoute("/_authenticated/purchase-returns")({
  head: () => pageHead("Purchase returns", "Raw material returned to suppliers."),
  component: () => <CrudPage config={config} />,
});
