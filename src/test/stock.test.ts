import { describe, expect, it } from "vitest";
import {
  batchAvailable,
  canTake,
  packWeightLabel,
  purchaseLotAvailable,
  saleReturnable,
  totalPackWeight,
  toCsv,
  toExcelXml,
} from "@/lib/stock";

describe("stock rules", () => {
  it("purchase lot stock subtracts returns and production use", () => {
    expect(purchaseLotAvailable(100, 10, 25)).toBe(65);
  });
  it("finished batch stock subtracts sales and adds customer returns", () => {
    expect(batchAvailable(50, 30, 5)).toBe(25);
  });
  it("a sale can only be returned up to what was sold", () => {
    expect(saleReturnable(20, 8)).toBe(12);
  });
  it("cannot take more than available or zero", () => {
    expect(canTake(11, 10)).toBe(false);
    expect(canTake(0, 10)).toBe(false);
    expect(canTake(10, 10)).toBe(true);
  });
  it("calculates pack weight without changing the stock quantity", () => {
    expect(totalPackWeight(10, 25)).toBe(250);
    expect(totalPackWeight(1, 25)).toBe(25);
    expect(packWeightLabel(10, 25, "kg")).toBe("250 kg");
    expect(packWeightLabel(10, 0, "kg")).toBeNull();
  });
  it("csv escapes commas", () => {
    expect(toCsv([{ a: "x,y", b: 1 }])).toBe('a,b\n"x,y",1');
  });
  it("creates an Excel worksheet with escaped text and numeric cells", () => {
    const xml = toExcelXml([{ item: "Oil & <salt>", qty: 2 }]);
    expect(xml).toContain('<Worksheet ss:Name="Report">');
    expect(xml).toContain("Oil &amp; &lt;salt&gt;");
    expect(xml).toContain('<Data ss:Type="Number">2</Data>');
  });
});
