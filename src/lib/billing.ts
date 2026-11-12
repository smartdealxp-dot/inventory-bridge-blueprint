// Bill maths shared by the invoice form preview. The database function
// create_invoice applies the same rules when the invoice is saved.

export type InvoiceType = "gst" | "non_gst";
export type TaxMode = "intra" | "inter" | "none";

export type LineInput = { qty: number | string; rate: number | string; discount_pct?: number | string; gst_rate?: number | string };
export type LineResult = { gross: number; discount: number; taxable: number; cgst: number; sgst: number; igst: number; amount: number };

const r2 = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;
const num = (v: unknown) => (v === "" || v == null || Number.isNaN(Number(v)) ? 0 : Number(v));

export function taxModeFor(type: InvoiceType, sellerState?: string | null, partyState?: string | null): TaxMode {
  if (type === "non_gst") return "none";
  const a = (sellerState ?? "").trim().toLowerCase();
  const b = (partyState ?? "").trim().toLowerCase();
  return a && b && a !== b ? "inter" : "intra";
}

export function calcLine(line: LineInput, mode: TaxMode): LineResult {
  const qty = num(line.qty);
  const rate = num(line.rate);
  const dp = Math.min(Math.max(num(line.discount_pct), 0), 100);
  const gr = mode === "none" ? 0 : Math.max(num(line.gst_rate), 0);
  const gross = r2(qty * rate);
  const discount = r2((gross * dp) / 100);
  const taxable = r2(gross - discount);
  const tax = r2((taxable * gr) / 100);
  let cgst = 0, sgst = 0, igst = 0;
  if (mode === "inter") igst = tax;
  else if (mode === "intra") {
    cgst = r2(tax / 2);
    sgst = r2(tax - cgst);
  }
  return { gross, discount, taxable, cgst, sgst, igst, amount: r2(taxable + cgst + sgst + igst) };
}

export function calcTotals(lines: LineInput[], mode: TaxMode) {
  const t = { subtotal: 0, discount: 0, taxable: 0, cgst: 0, sgst: 0, igst: 0 };
  for (const l of lines) {
    const c = calcLine(l, mode);
    t.subtotal += c.gross;
    t.discount += c.discount;
    t.taxable += c.taxable;
    t.cgst += c.cgst;
    t.sgst += c.sgst;
    t.igst += c.igst;
  }
  const exact = r2(t.taxable + t.cgst + t.sgst + t.igst);
  const grand = Math.round(exact);
  return {
    subtotal: r2(t.subtotal),
    discount: r2(t.discount),
    taxable: r2(t.taxable),
    cgst: r2(t.cgst),
    sgst: r2(t.sgst),
    igst: r2(t.igst),
    roundOff: r2(grand - exact),
    grand,
  };
}

/** Indian financial year (April–March) label, e.g. "2026-27". */
export function financialYear(date: string | Date) {
  const d = typeof date === "string" ? new Date(`${date.slice(0, 10)}T00:00:00`) : date;
  const y = d.getFullYear();
  const start = d.getMonth() >= 3 ? y : y - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, "0")}`;
}

export function invoiceNumber(prefix: string, date: string | Date, seq: number) {
  return `${prefix}/${financialYear(date)}/${String(seq).padStart(4, "0")}`;
}

const ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

function twoDigits(n: number) {
  return n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ""}`;
}
function threeDigits(n: number) {
  const h = Math.floor(n / 100);
  const rest = n % 100;
  return [h ? `${ONES[h]} Hundred` : "", rest ? twoDigits(rest) : ""].filter(Boolean).join(" ");
}

/** Rupee amount in words, Indian grouping (lakh, crore). */
export function amountInWords(amount: number) {
  const rupees = Math.floor(Math.abs(amount));
  const paise = Math.round((Math.abs(amount) - rupees) * 100);
  const parts: string[] = [];
  let n = rupees;
  const crore = Math.floor(n / 10000000); n %= 10000000;
  const lakh = Math.floor(n / 100000); n %= 100000;
  const thousand = Math.floor(n / 1000); n %= 1000;
  if (crore) parts.push(`${threeDigits(crore)} Crore`);
  if (lakh) parts.push(`${twoDigits(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigits(thousand)} Thousand`);
  if (n) parts.push(threeDigits(n));
  const words = parts.length ? parts.join(" ") : "Zero";
  return `Rupees ${words}${paise ? ` and ${twoDigits(paise)} Paise` : ""} Only`;
}
