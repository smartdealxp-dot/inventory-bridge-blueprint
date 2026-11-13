import { s, type CrudConfig, type Field } from "@/components/crud-page";
import { tableSource } from "@/lib/db";
import { INDIAN_STATES } from "@/lib/states";

export function partyConfig(kind: "suppliers" | "customers"): CrudConfig {
  const code = kind === "suppliers" ? "vendor_code" : "v_code";
  const noun = kind === "suppliers" ? "Supplier" : "Customer";
  return {
    title: kind === "suppliers" ? "Suppliers" : "Customers",
    description:
      kind === "suppliers" ? "Who you buy raw materials from." : "Who you produce for and sell to.",
    table: kind,
    source: tableSource(kind),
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
    fields: (): Field[] => [
      { name: "name", label: "Name", type: "text", required: true },
      { name: code, label: kind === "suppliers" ? "Vendor code" : "Customer code", type: "text" },
      { name: "contact", label: "Contact", type: "text" },
      { name: "gstin", label: "GSTIN", type: "text" },
      { name: "location", label: "Location", type: "text" },
      ...(kind === "customers"
        ? ([
            { name: "state", label: "State (decides CGST+SGST or IGST)", type: "select", options: INDIAN_STATES.map((x) => ({ value: x, label: x })) },
            { name: "email", label: "Email", type: "text" },
          ] satisfies Field[])
        : []),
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
      status: !!v.status,
      ...(kind === "customers" ? { state: s(v.state), email: s(v.email) } : {}),
    }),
    searchText: (r) => `${r.name} ${r[code] ?? ""} ${r.location ?? ""} ${r.gstin ?? ""}`,
    exportRow: (r) => ({
      name: r.name,
      code: r[code],
      contact: r.contact,
      gstin: r.gstin,
      location: r.location,
      address: r.address,
      ...(kind === "customers" ? { state: r.state, email: r.email } : {}),
    }),
  };
}
