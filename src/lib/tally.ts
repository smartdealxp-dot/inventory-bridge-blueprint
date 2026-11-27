export type TallyLedger = {
  name: string;
  parent: string;
  taxType?: "Central Tax" | "State Tax" | "Integrated Tax";
  gstin?: string | null;
  state?: string | null;
  address?: string | null;
};

export type TallyLedgerEntry = {
  ledger: string;
  side: "debit" | "credit";
  amount: number;
};

export type TallyVoucher = {
  guid: string;
  reference: string;
  date: string;
  type: "Sales" | "Purchase" | "Credit Note" | "Debit Note" | "Journal";
  partyLedger?: string;
  narration: string;
  entries: TallyLedgerEntry[];
  action?: "Create" | "Alter";
};

const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;
const amountText = (value: number) => round2(value).toFixed(2);

export function escapeTallyXml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function gstSplit(taxable: number, rate: number, interstate: boolean) {
  const tax = round2((taxable * rate) / 100);
  if (interstate) return { cgst: 0, sgst: 0, igst: tax };
  const cgst = round2(tax / 2);
  return { cgst, sgst: round2(tax - cgst), igst: 0 };
}

function requestEnvelope(company: string, report: "All Masters" | "Vouchers", messages: string[]) {
  return `<ENVELOPE><HEADER><VERSION>1</VERSION><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER><BODY><IMPORTDATA><REQUESTDESC><REPORTNAME>${report}</REPORTNAME><STATICVARIABLES><SVCURRENTCOMPANY>${escapeTallyXml(company)}</SVCURRENTCOMPANY><IMPORTDUPS>@@DUPIGNORE@@</IMPORTDUPS></STATICVARIABLES></REQUESTDESC><REQUESTDATA>${messages.join("")}</REQUESTDATA></IMPORTDATA></BODY></ENVELOPE>`;
}

export function buildTallyMastersXml(company: string, ledgers: TallyLedger[]) {
  const messages = ledgers.map((ledger) => {
    const taxFields = ledger.taxType
      ? `<TAXTYPE>GST</TAXTYPE><GSTTYPE>${escapeTallyXml(ledger.taxType)}</GSTTYPE>`
      : "";
    const partyFields = [
      ledger.gstin ? `<PARTYGSTIN>${escapeTallyXml(ledger.gstin)}</PARTYGSTIN>` : "",
      ledger.state ? `<STATENAME>${escapeTallyXml(ledger.state)}</STATENAME>` : "",
      ledger.gstin
        ? "<GSTREGISTRATIONTYPE>Regular</GSTREGISTRATIONTYPE><COUNTRYNAME>India</COUNTRYNAME>"
        : "",
      ledger.address
        ? `<ADDRESS.LIST><ADDRESS>${escapeTallyXml(ledger.address)}</ADDRESS></ADDRESS.LIST>`
        : "",
    ].join("");
    return `<TALLYMESSAGE xmlns:UDF="TallyUDF"><LEDGER NAME="${escapeTallyXml(ledger.name)}" ACTION="Create"><NAME>${escapeTallyXml(ledger.name)}</NAME><PARENT>${escapeTallyXml(ledger.parent)}</PARENT><ISBILLWISEON>${ledger.parent === "Sundry Debtors" || ledger.parent === "Sundry Creditors" ? "Yes" : "No"}</ISBILLWISEON>${taxFields}${partyFields}</LEDGER></TALLYMESSAGE>`;
  });
  return requestEnvelope(company, "All Masters", messages);
}

export function buildTallyVoucherXml(company: string, voucher: TallyVoucher) {
  if (!/^\d{8}$/.test(voucher.date)) throw new Error("Tally voucher date must use YYYYMMDD.");
  if (!voucher.entries.length) throw new Error("Tally voucher needs at least one ledger entry.");
  if (voucher.entries.some((entry) => !Number.isFinite(entry.amount) || entry.amount < 0)) {
    throw new Error("Tally voucher ledger amounts must be finite and non-negative.");
  }
  const debits = round2(
    voucher.entries
      .filter((entry) => entry.side === "debit")
      .reduce((sum, entry) => sum + entry.amount, 0),
  );
  const credits = round2(
    voucher.entries
      .filter((entry) => entry.side === "credit")
      .reduce((sum, entry) => sum + entry.amount, 0),
  );
  if (Math.abs(debits - credits) > 0.01) {
    throw new Error(
      `Tally voucher is not balanced (debits ${debits.toFixed(2)}, credits ${credits.toFixed(2)}).`,
    );
  }

  const entries = voucher.entries
    .filter((entry) => round2(entry.amount) !== 0)
    .map(
      (entry) =>
        `<ALLLEDGERENTRIES.LIST><LEDGERNAME>${escapeTallyXml(entry.ledger)}</LEDGERNAME><ISDEEMEDPOSITIVE>${entry.side === "debit" ? "Yes" : "No"}</ISDEEMEDPOSITIVE><AMOUNT>${entry.side === "debit" ? "-" : ""}${amountText(entry.amount)}</AMOUNT></ALLLEDGERENTRIES.LIST>`,
    )
    .join("");
  const party = voucher.partyLedger
    ? `<PARTYLEDGERNAME>${escapeTallyXml(voucher.partyLedger)}</PARTYLEDGERNAME>`
    : "";
  const message = `<TALLYMESSAGE xmlns:UDF="TallyUDF"><VOUCHER VCHTYPE="${voucher.type}" ACTION="${voucher.action ?? "Create"}"><DATE>${voucher.date}</DATE><VOUCHERTYPENAME>${voucher.type}</VOUCHERTYPENAME><GUID>${escapeTallyXml(voucher.guid)}</GUID><REFERENCE>${escapeTallyXml(voucher.reference)}</REFERENCE>${party}<NARRATION>${escapeTallyXml(voucher.narration)}</NARRATION>${entries}</VOUCHER></TALLYMESSAGE>`;
  return requestEnvelope(company, "Vouchers", [message]);
}

export function tallyDate(date: string | null | undefined) {
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date.slice(0, 10))) {
    throw new Error("Transaction date is missing or invalid.");
  }
  return date.slice(0, 10).replace(/-/g, "");
}
