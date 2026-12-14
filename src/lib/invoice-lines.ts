// Invoice line list helpers used by the new invoice form.

export type InvoiceLine = {
  key: string;
  product_id: number | null;
  description: string;
  barcode: string;
  hsn_code: string;
  unit: string;
  qty: string;
  rate: string;
  discount_pct: string;
  gst_rate: string;
};

export type LineProduct = {
  id: number;
  name: string;
  unit?: string | null;
  quantity_unit?: string | null;
  price?: number | string | null;
  barcode?: string | null;
  hsn_code?: string | null;
  gst_rate?: number | string | null;
};

let seq = 0;
const key = () => `l${Date.now().toString(36)}${(seq++).toString(36)}`;

export function blankLine(): InvoiceLine {
  return {
    key: key(),
    product_id: null,
    description: "",
    barcode: "",
    hsn_code: "",
    unit: "",
    qty: "1",
    rate: "",
    discount_pct: "0",
    gst_rate: "0",
  };
}

/** Add a product to the bill. Scanning / picking the same product again adds 1 to its quantity. */
export function addProductLine(lines: InvoiceLine[], p: LineProduct): InvoiceLine[] {
  const i = lines.findIndex((l) => l.product_id === p.id);
  if (i >= 0) {
    return lines.map((l, j) => (j === i ? { ...l, qty: String((Number(l.qty) || 0) + 1) } : l));
  }
  const line: InvoiceLine = {
    key: key(),
    product_id: p.id,
    description: p.name,
    barcode: p.barcode ?? "",
    hsn_code: p.hsn_code ?? "",
    unit: p.quantity_unit ?? "Nos",
    qty: "1",
    rate: String(Number(p.price ?? 0)),
    discount_pct: "0",
    gst_rate: String(Number(p.gst_rate ?? 0)),
  };
  // Replace a single untouched empty line instead of leaving it behind.
  const rest = lines.filter(
    (l) => l.product_id !== null || l.description.trim() !== "" || l.rate !== "",
  );
  return [...rest, line];
}
