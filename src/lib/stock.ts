// Pure stock rules shared by forms and reports. The database enforces the same
// rules with triggers; these helpers keep the UI in step with them.

/** Raw material left in a purchase lot: purchased − returned to supplier − used in production. */
export function purchaseLotAvailable(purchased: number, returned: number, used: number) {
  return Number(purchased) - Number(returned) - Number(used);
}

/** Finished goods left in a production batch: produced − sold + returned by customers. */
export function batchAvailable(produced: number, sold: number, returned: number) {
  return Number(produced) - Number(sold) + Number(returned);
}

/** Quantity of a sale that can still be returned. */
export function saleReturnable(sold: number, alreadyReturned: number) {
  return Number(sold) - Number(alreadyReturned);
}

export function canTake(requested: number, available: number) {
  return Number(requested) > 0 && Number(requested) <= Number(available);
}

export function money(n: number | string | null | undefined) {
  const v = Number(n ?? 0);
  return v.toLocaleString("en-IN", { maximumFractionDigits: 2, minimumFractionDigits: 2 });
}

export function qty(n: number | string | null | undefined) {
  return Number(n ?? 0).toLocaleString("en-IN", { maximumFractionDigits: 3 });
}

export function quantityUnitLabel(unit: string | null | undefined) {
  return unit?.trim() || "Nos";
}

export function quantityLabel(
  quantity: number | string | null | undefined,
  unit: string | null | undefined,
) {
  return `${qty(quantity)} ${quantityUnitLabel(unit)}`;
}

export function totalPackWeight(quantity: unknown, weightPerUnit: unknown) {
  const count = Number(quantity);
  const weight = Number(weightPerUnit);
  return Number.isFinite(count) && Number.isFinite(weight) ? count * weight : 0;
}

export function weightInKilograms(weight: unknown, unit: string | null | undefined) {
  const value = Number(weight);
  if (!Number.isFinite(value)) return null;
  const normalizedUnit = unit?.trim().toLowerCase();
  if (normalizedUnit === "kg") return value;
  if (normalizedUnit === "g" || normalizedUnit === "gm") return value / 1000;
  return null;
}

export function stockMovementTotals(
  movements: { product_id: number; qty_change: number | string }[],
) {
  const totals = new Map<number, { in: number; out: number }>();
  for (const movement of movements) {
    const change = Number(movement.qty_change);
    const total = totals.get(movement.product_id) ?? { in: 0, out: 0 };
    if (change > 0) total.in += change;
    else total.out += Math.abs(change);
    totals.set(movement.product_id, total);
  }
  return totals;
}

export function packWeightLabel(
  quantity: unknown,
  weightPerUnit: unknown,
  unit: string | null | undefined,
) {
  const weight = Number(weightPerUnit);
  if (!unit || !Number.isFinite(weight) || weight <= 0) return null;
  const normalizedUnit =
    unit.trim().toLowerCase() === "kg"
      ? "kg"
      : ["g", "gm"].includes(unit.trim().toLowerCase())
        ? "g"
        : unit;
  return `${qty(totalPackWeight(quantity, weight))} ${normalizedUnit}`;
}

export function toCsv(rows: Record<string, unknown>[]) {
  if (!rows.length) return "";
  const headers = Object.keys(rows[0] ?? {});
  const esc = (v: unknown) => {
    const s = v == null ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [headers.join(","), ...rows.map((r) => headers.map((h) => esc(r[h])).join(","))].join(
    "\n",
  );
}

export function downloadCsv(name: string, rows: Record<string, unknown>[]) {
  const blob = new Blob([toCsv(rows)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name.endsWith(".csv") ? name : `${name}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function xmlEscape(value: string) {
  const validXmlText = Array.from(value)
    .filter((character) => {
      const code = character.codePointAt(0) ?? 0;
      return (
        code === 0x9 ||
        code === 0xa ||
        code === 0xd ||
        (code >= 0x20 && code <= 0xd7ff) ||
        (code >= 0xe000 && code <= 0xfffd) ||
        (code >= 0x10000 && code <= 0x10ffff)
      );
    })
    .join("");
  return validXmlText
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function toExcelXml(rows: Record<string, unknown>[]) {
  if (!rows.length) return "";
  const headers = Object.keys(rows[0] ?? {});
  const cell = (value: unknown) => {
    const type = typeof value === "number" && Number.isFinite(value) ? "Number" : "String";
    const content = value == null ? "" : String(value);
    return `<Cell><Data ss:Type="${type}">${xmlEscape(content)}</Data></Cell>`;
  };
  const table = [
    `<Row>${headers.map(cell).join("")}</Row>`,
    ...rows.map((row) => `<Row>${headers.map((header) => cell(row[header])).join("")}</Row>`),
  ].join("");
  return `<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="Report"><Table>${table}</Table></Worksheet></Workbook>`;
}

export function downloadExcel(name: string, rows: Record<string, unknown>[]) {
  const content = toExcelXml(rows);
  if (!content) return;
  const blob = new Blob([content], { type: "application/vnd.ms-excel;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${name.replace(/[^a-z0-9_-]/gi, "-")}.xls`;
  a.click();
  URL.revokeObjectURL(url);
}
