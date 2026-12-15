import { createFileRoute } from "@tanstack/react-router";
import { CrudPage, n, s, type CrudConfig } from "@/components/crud-page";
import { ProductStockDetails } from "@/components/product-stock-details";
import { Badge } from "@/components/ui/badge";
import { money, packWeightLabel, qty, quantityLabel } from "@/lib/stock";
import { pageHead } from "@/lib/meta";
import { rowsOf, tableSource } from "@/lib/db";
import { GST_RATES } from "@/lib/states";

const PRODUCT_WEIGHT_UNITS = ["KG", "GM"];

async function listProducts() {
  const [products, stock] = await Promise.all([
    rowsOf("products", "*", (q) => q.order("name")),
    rowsOf("product_stock", "product_id,current_qty"),
  ]);
  const currentQty = new Map(stock.map((item) => [item.product_id, item.current_qty]));
  return products.map((product) => ({
    ...product,
    current_qty: currentQty.get(product.id) ?? 0,
  }));
}

const config: CrudConfig = {
  title: "Products",
  description: "Raw materials you purchase and finished goods you produce and sell.",
  table: "products",
  source: tableSource("products", "*", listProducts),
  noun: "Product",
  columns: [
    {
      label: "Name",
      details: true,
      render: (r) => <span className="font-medium">{r.name}</span>,
    },
    {
      label: "Type",
      render: (r) => (
        <Badge variant={r.type === "purchase" ? "secondary" : "outline"}>
          {r.type === "purchase" ? "Raw material" : "Finished good"}
        </Badge>
      ),
    },
    { label: "Barcode", render: (r) => <span className="num">{r.barcode ?? "—"}</span> },
    { label: "Weight per unit", num: true, render: (r) => qty(r.qty) },
    { label: "Weight unit", render: (r) => r.unit ?? "—" },
    { label: "Count unit", render: (r) => r.quantity_unit ?? "Nos" },
    {
      label: "Current stock",
      num: true,
      details: true,
      render: (r) =>
        `${quantityLabel(r.current_qty, r.quantity_unit)}${packWeightLabel(r.current_qty, r.qty, r.unit) ? ` · ${packWeightLabel(r.current_qty, r.qty, r.unit)}` : ""}`,
    },
    { label: "Price", num: true, render: (r) => money(r.price) },
    { label: "GST", num: true, render: (r) => `${Number(r.gst_rate ?? 0)}%` },
    { label: "Status", render: (r) => (r.status ? "Active" : "Inactive") },
  ],
  defaults: { type: "purchase", status: true, gst_rate: "0", unit: "KG", quantity_unit: "" },
  toForm: (r) => ({
    ...r,
    gst_rate: String(Number(r.gst_rate ?? 0)),
    quantity_unit: r.quantity_unit?.trim().toLowerCase() === "nos" ? "" : r.quantity_unit,
  }),
  fields: (_lk, editing) => [
    { name: "name", label: "Name", type: "text", required: true },
    {
      name: "type",
      label: "Type",
      type: "select",
      required: true,
      options: [
        { value: "purchase", label: "Raw material (purchased)" },
        { value: "sales", label: "Finished good (sold)" },
      ],
    },
    {
      name: "quantity_unit",
      label: "Count unit",
      type: "text",
      required: true,
    },
    {
      name: "qty",
      label: "Weight per unit",
      type: "number",
      hint: () => "Total weight = stock quantity × this weight (for example, 2 × 25 kg = 50 kg).",
    },
    {
      name: "unit",
      label: "Weight unit",
      type: "select",
      required: true,
      options: [
        ...PRODUCT_WEIGHT_UNITS.map((unit) => ({
          value: unit,
          label: unit === "KG" ? "kg" : "g",
        })),
        ...(editing?.unit && !PRODUCT_WEIGHT_UNITS.includes(editing.unit)
          ? [{ value: editing.unit, label: editing.unit }]
          : []),
      ],
    },
    { name: "price", label: "Price", type: "number" },
    { name: "barcode", label: "Barcode (leave blank to make one automatically)", type: "text" },
    { name: "hsn_code", label: "HSN / SAC code", type: "text" },
    {
      name: "gst_rate",
      label: "GST rate",
      type: "select",
      options: GST_RATES.map((g) => ({ value: String(g), label: `${g}%` })),
    },
    { name: "status", label: "Active", type: "switch" },
    { name: "description", label: "Description", type: "textarea" },
  ],
  details: (r) => <ProductStockDetails product={r} allowManualStockIn />,
  toRow: (v) => ({
    name: v.name,
    type: v.type,
    quantity_unit: s(v.quantity_unit)?.trim() || "Nos",
    unit: s(v.unit),
    price: n(v.price) ?? 0,
    qty: n(v.qty) ?? 0,
    status: !!v.status,
    description: s(v.description),
    barcode: s(v.barcode),
    hsn_code: s(v.hsn_code),
    gst_rate: n(v.gst_rate) ?? 0,
  }),
  searchText: (r) => `${r.name} ${r.barcode ?? ""} ${r.hsn_code ?? ""} ${r.description ?? ""}`,
  exportRow: (r) => ({
    name: r.name,
    type: r.type,
    barcode: r.barcode,
    hsn: r.hsn_code,
    gst_rate: r.gst_rate,
    unit: r.unit,
    quantity_unit: r.quantity_unit ?? "Nos",
    weight_per_unit: r.qty,
    price: r.price,
    status: r.status,
  }),
};

export const Route = createFileRoute("/_authenticated/products")({
  head: () => pageHead("Products", "Manage raw materials and finished goods."),
  component: () => <CrudPage config={config} />,
});
