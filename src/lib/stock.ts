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

export function toCsv(rows: Record<string, unknown>[]) {
  if (!rows.length) return "";
  const headers = Object.keys(rows[0] ?? {});
  const esc = (v: unknown) => {
    const s = v == null ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [headers.join(","), ...rows.map((r) => headers.map((h) => esc(r[h])).join(","))].join("\n");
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
