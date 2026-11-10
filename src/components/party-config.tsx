import { s, type CrudConfig } from "@/components/crud-page";
import { api, listAll } from "@/lib/api";

export function partyConfig(kind: "suppliers" | "customers"): CrudConfig {
  const code = kind === "suppliers" ? "vendorCode" : "vCode";
  const one = kind === "suppliers" ? "supplier" : "customer";
  const noun = kind === "suppliers" ? "Supplier" : "Customer";
  return {
    title: kind === "suppliers" ? "Suppliers" : "Customers",
    description:
      kind === "suppliers" ? "Who you buy raw materials from." : "Who you produce for and sell to.",
    table: kind,
    source: {
      list: () => listAll(`/${one}/${kind}`),
      save: (p, editing) =>
        api(editing ? `/${one}/${one}/${editing.id}` : `/${one}/${one}`, {
          method: "POST",
          body: editing ? { ...p, id: editing.id } : p,
        }),
      remove: (r) => api(`/${one}/${one}/${r.id}`, { method: "DELETE" }),
    },
    noun,
    columns: [
      { label: "Name", render: (r) => <span className="font-medium">{r.name}</span> },
      { label: "Code", render: (r) => r[code] ?? "—" },
      { label: "Location", render: (r) => r.location ?? "—" },
      { label: "Contact", render: (r) => r.contact ?? "—" },
      { label: "GSTIN", render: (r) => <span className="num">{r.gstin ?? "—"}</span> },
      { label: "Status", render: (r) => (r.status ? "Active" : "Inactive") },
    ],
    defaults: { status: true },
    fields: () => [
      { name: "name", label: "Name", type: "text", required: true },
      { name: code, label: kind === "suppliers" ? "Vendor code" : "Customer code", type: "text" },
      { name: "contact", label: "Contact", type: "text" },
      { name: "gstin", label: "GSTIN", type: "text" },
      { name: "location", label: "Location", type: "text" },
      { name: "status", label: "Active", type: "switch" },
      { name: "address", label: "Address", type: "textarea" },
    ],
    toRow: (v) => ({
      name: v.name,
      [code]: s(v[code]),
      contact: s(v.contact),
      gstin: s(v.gstin),
      location: s(v.location),
      address: s(v.address),
      status: v.status ? 1 : 0,
    }),
    searchText: (r) => `${r.name} ${r[code] ?? ""} ${r.location ?? ""} ${r.gstin ?? ""}`,
    exportRow: (r) => ({
      name: r.name,
      code: r[code],
      contact: r.contact,
      gstin: r.gstin,
      location: r.location,
      address: r.address,
    }),
  };
}
