import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import {
  buildTallyMastersXml,
  buildTallyVoucherXml,
  gstSplit,
  tallyDate,
  type TallyLedger,
  type TallyLedgerEntry,
  type TallyVoucher,
} from "@/lib/tally";

type TallySource =
  "purchase" | "sale" | "purchase_return" | "sales_return" | "production" | "invoice";

type SyncInput = {
  source: TallySource;
  id: number;
  company: string;
  port: 9000;
  action: "Create" | "Alter";
};
const TALLY_HTTP_PORT = 9000;

type PartyInfo = {
  id: number;
  name: string;
  gstin?: string | null;
  state?: string | null;
  address?: string | null;
};
type AuthenticatedSupabase = SupabaseClient<Database>;
type DataRow = {
  id?: unknown;
  name?: unknown;
  invoice_date?: unknown;
  purchase_date?: unknown;
  sale_date?: unknown;
  manufactured_on?: unknown;
  created_at?: unknown;
  batch_no?: unknown;
  qty?: unknown;
  return_qty?: unknown;
  price?: unknown;
  unit?: unknown;
  used_qty?: unknown;
  used_price?: unknown;
  invoice_type?: unknown;
  grand_total?: unknown;
  taxable_total?: unknown;
  cgst_total?: unknown;
  sgst_total?: unknown;
  igst_total?: unknown;
  customer_id?: unknown;
  party_name?: unknown;
  party_gstin?: unknown;
  place_of_supply?: unknown;
  party_state?: unknown;
  party_address?: unknown;
  invoice_no?: unknown;
  description?: unknown;
  gst_rate?: unknown;
  state?: unknown;
  gstin?: unknown;
  location?: unknown;
  address?: unknown;
  product?: DataRow | null;
  supplier?: DataRow | null;
  customer?: DataRow | null;
  production_materials?: DataRow[] | null;
  invoice_items?: DataRow[] | null;
};

const STATE_CODE_NAMES: Record<string, string> = {
  "01": "Jammu and Kashmir",
  "02": "Himachal Pradesh",
  "03": "Punjab",
  "04": "Chandigarh",
  "05": "Uttarakhand",
  "06": "Haryana",
  "07": "Delhi",
  "08": "Rajasthan",
  "09": "Uttar Pradesh",
  "10": "Bihar",
  "11": "Sikkim",
  "12": "Arunachal Pradesh",
  "13": "Nagaland",
  "14": "Manipur",
  "15": "Mizoram",
  "16": "Tripura",
  "17": "Meghalaya",
  "18": "Assam",
  "19": "West Bengal",
  "20": "Jharkhand",
  "21": "Odisha",
  "22": "Chhattisgarh",
  "23": "Madhya Pradesh",
  "24": "Gujarat",
  "25": "Daman and Diu",
  "26": "Dadra and Nagar Haveli and Daman and Diu",
  "27": "Maharashtra",
  "28": "Andhra Pradesh",
  "29": "Karnataka",
  "30": "Goa",
  "31": "Lakshadweep",
  "32": "Kerala",
  "33": "Tamil Nadu",
  "34": "Puducherry",
  "35": "Andaman and Nicobar Islands",
  "36": "Telangana",
  "37": "Andhra Pradesh",
  "38": "Ladakh",
};

const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;
const asText = (value: unknown) => (value == null ? "" : String(value).trim());
const asNumber = (value: unknown) => {
  const parsed = Number(value ?? 0);
  if (!Number.isFinite(parsed)) throw new Error("Transaction contains an invalid amount.");
  return parsed;
};

function assertSyncInput(value: unknown): SyncInput {
  if (!value || typeof value !== "object") throw new Error("Tally sync request is invalid.");
  const input = value as Record<string, unknown>;
  const sources: TallySource[] = [
    "purchase",
    "sale",
    "purchase_return",
    "sales_return",
    "production",
    "invoice",
  ];
  if (!sources.includes(input["source"] as TallySource))
    throw new Error("Unsupported Tally transaction type.");
  if (!Number.isSafeInteger(input["id"]) || Number(input["id"]) <= 0)
    throw new Error("Transaction ID is invalid.");
  if (
    typeof input["company"] !== "string" ||
    !input["company"].trim() ||
    input["company"].length > 200
  ) {
    throw new Error("Enter the exact TallyPrime company name.");
  }
  if (Number(input["port"]) !== TALLY_HTTP_PORT)
    throw new Error("TallyPrime sync is restricted to the local default HTTP port 9000.");
  if (input["action"] !== "Create" && input["action"] !== "Alter")
    throw new Error("Tally sync action is invalid.");
  return {
    source: input["source"] as TallySource,
    id: Number(input["id"]),
    company: (input["company"] as string).trim(),
    port: TALLY_HTTP_PORT,
    action: input["action"],
  };
}

function assertTallyDesktop() {
  if (process.env["INVENTORY_DESKTOP"] !== "1") {
    throw new Error("TallyPrime sync is available only in the installed Windows desktop app.");
  }
}

function readTag(xml: string, name: string) {
  const match = xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, "i"));
  return match?.[1]?.trim() ?? "";
}

function checkTallyResponse(xml: string) {
  if (!/<ENVELOPE[\s>]/i.test(xml)) throw new Error("TallyPrime returned an invalid XML response.");
  const errors = Number(readTag(xml, "ERRORS") || 0);
  const status = readTag(xml, "STATUS");
  if (status === "0" || errors > 0) {
    const lineError = readTag(xml, "LINEERROR") || readTag(xml, "DESC");
    throw new Error(
      `TallyPrime rejected the import: ${lineError || `${errors || "unknown"} errors.`}`,
    );
  }
  return xml;
}

async function postTallyXml(port: number, xml: string) {
  let lastError: Error | undefined;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}`, {
        method: "POST",
        headers: { "Content-Type": "text/xml; charset=utf-8" },
        body: xml,
        signal: AbortSignal.timeout(12000),
      });
      const body = await response.text();
      if (!response.ok)
        throw new Error(`TallyPrime HTTP error ${response.status}: ${body.slice(0, 300)}`);
      return checkTallyResponse(body);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown connection error.";
      lastError = error instanceof Error ? error : new Error(message);
      if (message.includes("TallyPrime rejected") || message.includes("invalid XML response"))
        throw lastError;
      if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)));
    }
  }
  throw new Error(
    `Could not connect to TallyPrime at 127.0.0.1:${port}. ${lastError?.message ?? ""}`,
  );
}

function makeGuid(source: TallySource, id: number) {
  const input = `inventory-bridge:${source}:${id}`;
  const seeds = [0x811c9dc5, 0x9e3779b9, 0x85ebca6b, 0xc2b2ae35];
  let hex = seeds
    .map((seed) => {
      let hash = seed;
      for (let index = 0; index < input.length; index += 1) {
        hash = Math.imul(hash ^ input.charCodeAt(index), 0x01000193);
      }
      return (hash >>> 0).toString(16).padStart(8, "0");
    })
    .join("");
  hex = `${hex.slice(0, 12)}5${hex.slice(13)}`;
  hex = `${hex.slice(0, 16)}8${hex.slice(17)}`;
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function stateFromGstin(gstin: string | null | undefined) {
  return gstin ? (STATE_CODE_NAMES[gstin.slice(0, 2)] ?? "") : "";
}

function normalizedState(value: string | null | undefined, gstin?: string | null) {
  const entered = asText(value);
  if (entered) {
    const normalized = entered.toLowerCase().replace(/[^a-z]/g, "");
    const known = Object.values(STATE_CODE_NAMES).find(
      (state) => state.toLowerCase().replace(/[^a-z]/g, "") === normalized,
    );
    if (known) return known;
  }
  return stateFromGstin(gstin);
}

function partyLedger(prefix: "Customer" | "Supplier", party: PartyInfo) {
  return `${prefix} - ${party.id} - ${party.name}`;
}

function gstEntries(
  taxable: number,
  rate: number,
  interstate: boolean,
  inputTax: boolean,
  reverse = false,
): TallyLedgerEntry[] {
  if (rate === 0 || taxable === 0) return [];
  const split = gstSplit(taxable, rate, interstate);
  const side: TallyLedgerEntry["side"] = inputTax !== reverse ? "debit" : "credit";
  const prefix = inputTax ? "Input" : "Output";
  const entries: TallyLedgerEntry[] = [];
  if (split.cgst) entries.push({ ledger: `${prefix} CGST`, side, amount: split.cgst });
  if (split.sgst) entries.push({ ledger: `${prefix} SGST`, side, amount: split.sgst });
  if (split.igst) entries.push({ ledger: `${prefix} IGST`, side, amount: split.igst });
  return entries;
}

function addBaseLedgers(ledgers: TallyLedger[], includeInput: boolean, includeOutput: boolean) {
  ledgers.push({ name: "Sales", parent: "Sales Accounts" });
  ledgers.push({ name: "Purchases", parent: "Purchase Accounts" });
  ledgers.push({ name: "Rounding Off", parent: "Indirect Expenses" });
  if (includeInput) {
    ledgers.push(
      { name: "Input CGST", parent: "Duties & Taxes", taxType: "Central Tax" },
      { name: "Input SGST", parent: "Duties & Taxes", taxType: "State Tax" },
      { name: "Input IGST", parent: "Duties & Taxes", taxType: "Integrated Tax" },
    );
  }
  if (includeOutput) {
    ledgers.push(
      { name: "Output CGST", parent: "Duties & Taxes", taxType: "Central Tax" },
      { name: "Output SGST", parent: "Duties & Taxes", taxType: "State Tax" },
      { name: "Output IGST", parent: "Duties & Taxes", taxType: "Integrated Tax" },
    );
  }
}

function partyMaster(party: PartyInfo, prefix: "Customer" | "Supplier"): TallyLedger {
  return {
    name: partyLedger(prefix, party),
    parent: prefix === "Customer" ? "Sundry Debtors" : "Sundry Creditors",
    gstin: party.gstin || null,
    state: normalizedState(party.state, party.gstin) || null,
    address: party.address || null,
  };
}

function transactionEntry(input: {
  source: TallySource;
  id: number;
  row: DataRow;
  companyState: string;
  product?: DataRow | null;
  party?: PartyInfo | null;
  materials?: DataRow[];
  invoiceItems?: DataRow[];
}): { voucher: TallyVoucher; ledgers: TallyLedger[] } {
  const { source, id, row, companyState } = input;
  const date = tallyDate(
    asText(
      row.invoice_date ||
        row.purchase_date ||
        row.sale_date ||
        row.manufactured_on ||
        row.created_at,
    ),
  );
  const ledgers: TallyLedger[] = [];
  const entries: TallyLedgerEntry[] = [];
  let voucherType: TallyVoucher["type"] = "Journal";
  let reference = "";
  let narration = "";
  let taxable = 0;
  let taxRate = 0;
  let taxAction: "sale" | "purchase" | "sale-return" | "purchase-return" | null = null;
  let interstate = false;
  let party: PartyInfo | null = input.party ?? null;

  if (source === "production") {
    const materials = input.materials ?? [];
    if (!materials.length) throw new Error("Production batch has no raw-material lines to post.");
    const materialValue = round2(
      materials.reduce((sum, material) => {
        const cost = material.used_price;
        if (cost == null)
          throw new Error(
            "A production material is missing its cost; update the batch before syncing.",
          );
        return sum + asNumber(material.used_qty) * asNumber(cost);
      }, 0),
    );
    if (materialValue <= 0)
      throw new Error("Production batch has no positive material cost to post.");
    voucherType = "Journal";
    reference = `IB-PROD-${id}`;
    narration = `Production batch ${asText(row.batch_no) || id} · ${asText(input.product?.name)}`;
    ledgers.push(
      { name: "Raw Material Inventory", parent: "Stock-in-Hand" },
      { name: "Finished Goods Inventory", parent: "Stock-in-Hand" },
    );
    entries.push(
      { ledger: "Finished Goods Inventory", side: "debit", amount: materialValue },
      { ledger: "Raw Material Inventory", side: "credit", amount: materialValue },
    );
  } else if (source === "invoice") {
    const invoiceItems = input.invoiceItems ?? [];
    if (!invoiceItems.length) throw new Error("Invoice has no item lines to post.");
    if (asText(row.invoice_type) !== "gst") {
      taxable = round2(asNumber(row.grand_total));
    } else {
      taxable = round2(asNumber(row.taxable_total));
    }
    const cgst = round2(asNumber(row.cgst_total));
    const sgst = round2(asNumber(row.sgst_total));
    const igst = round2(asNumber(row.igst_total));
    const partyTotal = round2(asNumber(row.grand_total));
    party = {
      id: Number(row.customer_id || 0),
      name: asText(row.party_name),
      gstin: asText(row.party_gstin) || null,
      state: asText(row.place_of_supply || row.party_state) || null,
      address: asText(row.party_address) || null,
    };
    if (!party.name) throw new Error("Invoice party name is missing.");
    voucherType = "Sales";
    reference = asText(row.invoice_no) || `IB-INV-${id}`;
    narration = `Invoice ${reference} · ${invoiceItems
      .map((item) => asText(item.description))
      .filter(Boolean)
      .join(", ")
      .slice(0, 240)}`;
    taxAction = "sale";
    entries.push(
      { ledger: partyLedger("Customer", party), side: "debit", amount: partyTotal },
      { ledger: "Sales", side: "credit", amount: taxable },
    );
    if (cgst) entries.push({ ledger: "Output CGST", side: "credit", amount: cgst });
    if (sgst) entries.push({ ledger: "Output SGST", side: "credit", amount: sgst });
    if (igst) entries.push({ ledger: "Output IGST", side: "credit", amount: igst });
    const roundOff = round2(partyTotal - taxable - cgst - sgst - igst);
    if (roundOff > 0) entries.push({ ledger: "Rounding Off", side: "credit", amount: roundOff });
    if (roundOff < 0)
      entries.push({ ledger: "Rounding Off", side: "debit", amount: Math.abs(roundOff) });
  } else {
    if (!input.product) throw new Error("Transaction product details are missing.");
    const quantity = asNumber(
      source === "sales_return" || source === "purchase_return" ? row.return_qty : row.qty,
    );
    const rate = asNumber(row.price);
    taxable = round2(quantity * rate);
    taxRate = asNumber(input.product.gst_rate);
    party = input.party ?? null;
    if (!party?.name) throw new Error("Transaction party details are missing.");
    const companyPlace = normalizedState(companyState);
    const partyPlace = normalizedState(party.state, party.gstin);
    if (taxRate > 0 && (!companyPlace || !partyPlace)) {
      throw new Error(
        "Set the business state and the party state/GSTIN before GST vouchers can sync.",
      );
    }
    interstate = !!companyPlace && !!partyPlace && companyPlace !== partyPlace;
    const tax = gstSplit(taxable, taxRate, interstate);
    const taxTotal = round2(tax.cgst + tax.sgst + tax.igst);
    const isSales = source === "sale" || source === "sales_return";
    const isReturn = source === "sales_return" || source === "purchase_return";
    const partyType = isSales ? "Customer" : "Supplier";
    const partyParent = partyMaster(party, partyType);
    ledgers.push(partyParent);
    if (isSales) {
      voucherType = source === "sales_return" ? "Credit Note" : "Sales";
      taxAction = source === "sales_return" ? "sale-return" : "sale";
      entries.push(
        {
          ledger: partyLedger("Customer", party),
          side: isReturn ? "credit" : "debit",
          amount: round2(taxable + taxTotal),
        },
        { ledger: "Sales", side: isReturn ? "debit" : "credit", amount: taxable },
      );
    } else {
      voucherType = source === "purchase_return" ? "Debit Note" : "Purchase";
      taxAction = source === "purchase_return" ? "purchase-return" : "purchase";
      entries.push(
        {
          ledger: partyLedger("Supplier", party),
          side: isReturn ? "debit" : "credit",
          amount: round2(taxable + taxTotal),
        },
        { ledger: "Purchases", side: isReturn ? "credit" : "debit", amount: taxable },
      );
    }
    entries.push(...gstEntries(taxable, taxRate, interstate, !isSales, isReturn));
    const productName = asText(input.product.name);
    reference =
      asText(row.invoice_no) ||
      asText(row.batch_no) ||
      `IB-${source.toUpperCase().replace(/_/g, "-")}-${id}`;
    narration =
      `${source.replace(/_/g, " ")} · ${productName} · ${quantity} ${asText(row.unit || input.product.unit)}`.slice(
        0,
        250,
      );
  }

  if (taxAction) {
    const includeInput = taxAction.startsWith("purchase");
    const includeOutput = taxAction.startsWith("sale");
    addBaseLedgers(ledgers, includeInput, includeOutput);
    if (party && source !== "invoice") {
      ledgers.push(partyMaster(party, includeInput ? "Supplier" : "Customer"));
    } else if (party && source === "invoice") {
      ledgers.push(partyMaster(party, "Customer"));
    }
  }
  const uniqueLedgers = [...new Map(ledgers.map((ledger) => [ledger.name, ledger])).values()];
  const voucher: TallyVoucher = {
    guid: makeGuid(source, id),
    reference,
    date,
    type: voucherType,
    ...(party && (source === "invoice" || source !== "production")
      ? {
          partyLedger: partyLedger(
            source === "purchase" || source === "purchase_return" ? "Supplier" : "Customer",
            party,
          ),
        }
      : {}),
    narration: `${narration} [Inventory Bridge ${source} #${id}]`,
    entries,
  };
  return { voucher, ledgers: uniqueLedgers };
}

async function loadAndBuild(context: { supabase: AuthenticatedSupabase }, input: SyncInput) {
  const { data: companyRow, error: companyError } = await context.supabase
    .from("company_settings")
    .select("name,state")
    .eq("id", 1)
    .maybeSingle();
  if (companyError) throw new Error(`Could not load business details: ${companyError.message}`);
  const companyState = asText(companyRow?.state);
  let row: DataRow;
  let product: DataRow | null = null;
  let party: PartyInfo | null = null;
  let materials: DataRow[] = [];
  let invoiceItems: DataRow[] = [];

  if (input.source === "purchase") {
    const result = await context.supabase
      .from("purchases")
      .select(
        "*, product:products(name,unit,gst_rate), supplier:suppliers(id,name,gstin,location,address)",
      )
      .eq("id", input.id)
      .single();
    if (result.error) throw new Error(`Could not load purchase: ${result.error.message}`);
    row = result.data as unknown as DataRow;
    product = row.product ?? null;
    const supplier = row.supplier;
    if (!supplier) throw new Error("Purchase supplier details are missing.");
    party = {
      id: Number(supplier.id),
      name: asText(supplier.name),
      gstin: asText(supplier.gstin) || null,
      state: asText(supplier.location) || null,
      address: asText(supplier.address) || null,
    };
  } else if (input.source === "sale") {
    const result = await context.supabase
      .from("sales")
      .select(
        "*, product:products(name,unit,gst_rate), customer:customers(id,name,gstin,state,address)",
      )
      .eq("id", input.id)
      .single();
    if (result.error) throw new Error(`Could not load sale: ${result.error.message}`);
    row = result.data as unknown as DataRow;
    product = row.product ?? null;
    const customer = row.customer;
    if (!customer) throw new Error("Sale customer details are missing.");
    party = {
      id: Number(customer.id),
      name: asText(customer.name),
      gstin: asText(customer.gstin) || null,
      state: asText(customer.state) || null,
      address: asText(customer.address) || null,
    };
  } else if (input.source === "purchase_return") {
    const result = await context.supabase
      .from("purchase_returns")
      .select(
        "*, product:products(name,unit,gst_rate), supplier:suppliers(id,name,gstin,location,address)",
      )
      .eq("id", input.id)
      .single();
    if (result.error) throw new Error(`Could not load purchase return: ${result.error.message}`);
    row = result.data as unknown as DataRow;
    product = row.product ?? null;
    const supplier = row.supplier;
    if (!supplier) throw new Error("Purchase return supplier details are missing.");
    party = {
      id: Number(supplier.id),
      name: asText(supplier.name),
      gstin: asText(supplier.gstin) || null,
      state: asText(supplier.location) || null,
      address: asText(supplier.address) || null,
    };
  } else if (input.source === "sales_return") {
    const result = await context.supabase
      .from("sales_returns")
      .select(
        "*, product:products(name,unit,gst_rate), customer:customers(id,name,gstin,state,address)",
      )
      .eq("id", input.id)
      .single();
    if (result.error) throw new Error(`Could not load sales return: ${result.error.message}`);
    row = result.data as unknown as DataRow;
    product = row.product ?? null;
    const customer = row.customer;
    if (!customer) throw new Error("Sales return customer details are missing.");
    party = {
      id: Number(customer.id),
      name: asText(customer.name),
      gstin: asText(customer.gstin) || null,
      state: asText(customer.state) || null,
      address: asText(customer.address) || null,
    };
  } else if (input.source === "production") {
    const result = await context.supabase
      .from("productions")
      .select(
        "*, product:products(name), production_materials(used_qty,used_price,product:products(name))",
      )
      .eq("id", input.id)
      .single();
    if (result.error) throw new Error(`Could not load production batch: ${result.error.message}`);
    row = result.data as unknown as DataRow;
    product = row.product ?? null;
    materials = row.production_materials ?? [];
  } else {
    const result = await context.supabase
      .from("invoices")
      .select("*, invoice_items(*)")
      .eq("id", input.id)
      .single();
    if (result.error) throw new Error(`Could not load invoice: ${result.error.message}`);
    row = result.data as unknown as DataRow;
    invoiceItems = row.invoice_items ?? [];
  }

  const built = transactionEntry({
    source: input.source,
    id: input.id,
    row,
    companyState,
    product,
    party,
    materials,
    invoiceItems,
  });
  return { ...built, row };
}

async function assertCanManage(context: { supabase: AuthenticatedSupabase; userId: string }) {
  const { data, error } = await context.supabase.rpc("can_manage", { _user_id: context.userId });
  if (error) throw new Error(`Could not verify access to Tally sync: ${error.message}`);
  if (!data) throw new Error("Only admins and store managers can sync transactions to TallyPrime.");
}

export const syncTallyTransaction = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(assertSyncInput)
  .handler(async ({ data, context }) => {
    assertTallyDesktop();
    await assertCanManage(context);
    const built = await loadAndBuild(context, data);
    const masters = built.ledgers;
    const masterXml = buildTallyMastersXml(data.company, masters);
    checkTallyResponse(await postTallyXml(data.port, masterXml));
    const voucher = { ...built.voucher, action: data.action };
    checkTallyResponse(await postTallyXml(data.port, buildTallyVoucherXml(data.company, voucher)));
    return {
      voucherType: voucher.type,
      reference: voucher.reference,
      syncedAt: new Date().toISOString(),
    };
  });

function assertTestInput(value: unknown) {
  if (!value || typeof value !== "object")
    throw new Error("Tally connection settings are invalid.");
  const input = value as Record<string, unknown>;
  if (
    typeof input["company"] !== "string" ||
    !input["company"].trim() ||
    input["company"].length > 200
  ) {
    throw new Error("Enter the exact TallyPrime company name.");
  }
  if (Number(input["port"]) !== TALLY_HTTP_PORT) {
    throw new Error("TallyPrime sync is restricted to the local default HTTP port 9000.");
  }
  return { company: (input["company"] as string).trim(), port: TALLY_HTTP_PORT };
}

export const testTallyConnection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(assertTestInput)
  .handler(async ({ data, context }) => {
    assertTallyDesktop();
    await assertCanManage(context);
    const xml = `<ENVELOPE><HEADER><VERSION>1</VERSION><TALLYREQUEST>Export Data</TALLYREQUEST><TYPE>DATA</TYPE><ID>List of Companies</ID></HEADER><BODY><DESC><STATICVARIABLES><SVCURRENTCOMPANY>${data.company.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")}</SVCURRENTCOMPANY></STATICVARIABLES></DESC></BODY></ENVELOPE>`;
    const response = await postTallyXml(data.port, xml);
    if (!response.toLowerCase().includes(data.company.toLowerCase())) {
      throw new Error(
        `TallyPrime responded, but company "${data.company}" was not found. Check the exact company name.`,
      );
    }
    return { company: data.company, connected: true };
  });
