// Barcode helpers. Product barcodes default to "P" + 8-digit id (set by the database).

export function defaultBarcode(productId: number) {
  return `P${String(productId).padStart(8, "0")}`;
}

export function cleanScan(raw: string) {
  return raw.replace(/[\r\n\t]/g, "").trim();
}

/** Signed stock change for one scan. Stock in adds, stock out removes. */
export function scanChange(mode: "in" | "out", qty: number | string) {
  const q = Math.abs(Number(qty) || 0);
  return mode === "in" ? q : -q;
}
