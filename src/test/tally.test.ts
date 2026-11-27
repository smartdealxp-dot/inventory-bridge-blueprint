import { describe, expect, it } from "vitest";
import {
  buildTallyMastersXml,
  buildTallyVoucherXml,
  escapeTallyXml,
  gstSplit,
  tallyDate,
} from "@/lib/tally";

describe("TallyPrime XML", () => {
  it("escapes master names and sends ledgers beneath standard groups", () => {
    const xml = buildTallyMastersXml("Factory & Co.", [
      { name: "Customer <North>", parent: "Sundry Debtors", gstin: "20ABCDE1234F1Z5" },
    ]);

    expect(xml).toContain("<SVCURRENTCOMPANY>Factory &amp; Co.</SVCURRENTCOMPANY>");
    expect(xml).toContain('LEDGER NAME="Customer &lt;North&gt;" ACTION="Create"');
    expect(xml).toContain("<PARENT>Sundry Debtors</PARENT>");
    expect(xml).toContain("<PARTYGSTIN>20ABCDE1234F1Z5</PARTYGSTIN>");
  });

  it("creates balanced, duplicate-ignored vouchers with stable external GUIDs", () => {
    const xml = buildTallyVoucherXml("Factory", {
      guid: "d3d5fcf6-c198-5ef1-a9cd-6ee60834988a",
      reference: "SALE-52",
      date: "20260420",
      type: "Sales",
      partyLedger: "Customer - 4",
      narration: "Goods & packing",
      entries: [
        { ledger: "Customer - 4", side: "debit", amount: 118 },
        { ledger: "Sales", side: "credit", amount: 100 },
        { ledger: "Output CGST", side: "credit", amount: 9 },
        { ledger: "Output SGST", side: "credit", amount: 9 },
      ],
    });

    expect(xml).toContain("<IMPORTDUPS>@@DUPIGNORE@@</IMPORTDUPS>");
    expect(xml).toContain('<VOUCHER VCHTYPE="Sales" ACTION="Create">');
    expect(xml).toContain("<GUID>d3d5fcf6-c198-5ef1-a9cd-6ee60834988a</GUID>");
    expect(xml).toContain("<NARRATION>Goods &amp; packing</NARRATION>");
    expect(xml.match(/<ALLLEDGERENTRIES\.LIST>/g)).toHaveLength(4);
  });

  it("rejects unbalanced vouchers instead of sending incorrect books", () => {
    expect(() =>
      buildTallyVoucherXml("Factory", {
        guid: "voucher-guid",
        reference: "PUR-9",
        date: "20260420",
        type: "Purchase",
        narration: "Purchase",
        entries: [
          { ledger: "Purchases", side: "debit", amount: 100 },
          { ledger: "Supplier", side: "credit", amount: 118 },
        ],
      }),
    ).toThrow(/not balanced/);
  });

  it("splits intra-state GST and keeps inter-state GST as IGST", () => {
    expect(gstSplit(1000, 18, false)).toEqual({ cgst: 90, sgst: 90, igst: 0 });
    expect(gstSplit(1000, 18, true)).toEqual({ cgst: 0, sgst: 0, igst: 180 });
    expect(gstSplit(1000, 5, false)).toEqual({ cgst: 25, sgst: 25, igst: 0 });
  });

  it("formats dates and escapes XML text", () => {
    expect(tallyDate("2026-04-20T12:00:00Z")).toBe("20260420");
    expect(escapeTallyXml(`A & B "x"`)).toBe("A &amp; B &quot;x&quot;");
    expect(() => tallyDate("20-04-2026")).toThrow(/date/);
  });
});
