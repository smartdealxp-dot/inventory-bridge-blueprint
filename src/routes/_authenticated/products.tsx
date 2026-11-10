import { createFileRoute } from "@tanstack/react-router";
import { CrudPage, n, s, type CrudConfig } from "@/components/crud-page";
import { Badge } from "@/components/ui/badge";
import { money, qty } from "@/lib/stock";
import { pageHead } from "@/lib/meta";
import { api, listAll } from "@/lib/api";

const config: CrudConfig = {
  title: "Products",
  description: "Raw materials you purchase and finished goods you produce and sell.",
  table: "products",
  source: {
    list: () => listAll("/product/products"),
    save: (p, editing) =>
      api(editing ? `/product/product/${editing.id}` : "/product/product", {
        method: "POST",
        body: editing ? { ...p, id: editing.id } : p,
      }),
    remove: (r) => api(`/product/product/${r.id}`, { method: "DELETE" }),
  },
  noun: "Product",
  columns: [
    { label: "Name", render: (r) => <span className="font-medium">{r.name}</span> },
    {
      label: "Type",
      render: (r) => (
        <Badge variant={r.type === "purchase" ? "secondary" : "outline"}>
          {r.type === "purchase" ? "Raw material" : "Finished good"}
        </Badge>
      ),
    },
    { label: "Unit", render: (r) => r.unit ?? "—" },
    { label: "Opening qty", num: true, render: (r) => qty(r.qty) },
    { label: "Price", num: true, render: (r) => money(r.price) },
    { label: "Status", render: (r) => (r.status ? "Active" : "Inactive") },
  ],
  defaults: { type: "purchase", status: true },
  fields: () => [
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
    { name: "unit", label: "Unit", type: "text" },
    { name: "price", label: "Price", type: "number" },
    { name: "qty", label: "Opening qty", type: "number" },
    { name: "status", label: "Active", type: "switch" },
    { name: "description", label: "Description", type: "textarea" },
  ],
  toRow: (v) => ({
    name: v.name,
    type: v.type,
    unit: s(v.unit),
    price: n(v.price) ?? 0,
    qty: n(v.qty) ?? 0,
    status: v.status ? 1 : 0,
    description: s(v.description),
  }),
  searchText: (r) => `${r.name} ${r.description ?? ""}`,
  exportRow: (r) => ({ name: r.name, type: r.type, unit: r.unit, qty: r.qty, price: r.price, status: r.status }),
};

export const Route = createFileRoute("/_authenticated/products")({
  head: () => pageHead("Products", "Manage raw materials and finished goods."),
  component: () => <CrudPage config={config} />,
});
