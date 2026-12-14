import { describe, expect, it } from "vitest";
import {
  amountInWords,
  calcLine,
  calcTotals,
  financialYear,
  invoiceNumber,
  taxModeFor,
} from "@/lib/billing";
import { cleanScan, scanChange } from "@/lib/barcode";

describe("billing rules", () => {
  it("same state GST bill splits tax into CGST and SGST", () => {
    const l = calcLine({ qty: 2, rate: 500, discount_pct: 10, gst_rate: 18 }, "intra");
    expect(l).toMatchObject({
      gross: 1000,
      discount: 100,
      taxable: 900,
      cgst: 81,
      sgst: 81,
      igst: 0,
      amount: 1062,
    });
  });
  it("other state GST bill charges IGST", () => {
    const l = calcLine({ qty: 1, rate: 1000, gst_rate: 12 }, "inter");
    expect(l).toMatchObject({ cgst: 0, sgst: 0, igst: 120, amount: 1120 });
  });
  it("non-GST bill charges no tax", () => {
    expect(calcLine({ qty: 3, rate: 100, gst_rate: 18 }, "none").amount).toBe(300);
  });
  it("tax mode depends on seller and party state", () => {
    expect(taxModeFor("gst", "Maharashtra", "Gujarat")).toBe("inter");
    expect(taxModeFor("gst", "Maharashtra", "maharashtra")).toBe("intra");
    expect(taxModeFor("non_gst", "Maharashtra", "Gujarat")).toBe("none");
  });
  it("grand total rounds to the nearest rupee", () => {
    const t = calcTotals([{ qty: 1, rate: 99.6, gst_rate: 0 }], "intra");
    expect(t.grand).toBe(100);
    expect(t.roundOff).toBe(0.4);
  });
  it("invoice numbers follow the April–March financial year", () => {
    expect(financialYear("2026-03-31")).toBe("2025-26");
    expect(financialYear("2026-04-01")).toBe("2026-27");
    expect(invoiceNumber("INV", "2026-11-12", 7)).toBe("INV/2026-27/0007");
  });
  it("amount in words uses lakh grouping", () => {
    expect(amountInWords(125000)).toBe("Rupees One Lakh Twenty Five Thousand Only");
  });
});

describe("barcode scans", () => {
  it("stock in adds and stock out removes", () => {
    expect(scanChange("in", 5)).toBe(5);
    expect(scanChange("out", 2)).toBe(-2);
  });
  it("scanner line endings are stripped", () => {
    expect(cleanScan("P00000012\r\n")).toBe("P00000012");
  });
});

import { addProductLine, blankLine } from "@/lib/invoice-lines";

describe("invoice items from barcode", () => {
  const p = {
    id: 7,
    name: "Soap",
    price: 40,
    gst_rate: 18,
    barcode: "P00000007",
    unit: "KG",
    quantity_unit: "Nos",
  };
  it("scanning a product adds it with its price and GST rate", () => {
    const lines = addProductLine([blankLine()], p);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({
      product_id: 7,
      description: "Soap",
      rate: "40",
      gst_rate: "18",
      qty: "1",
      unit: "Nos",
    });
  });
  it("scanning the same product again adds 1 to its quantity", () => {
    const lines = addProductLine(addProductLine([], p), p);
    expect(lines).toHaveLength(1);
    expect(lines[0]?.qty).toBe("2");
  });
});
