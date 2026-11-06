import { describe, expect, it } from "vitest";
import { batchAvailable, canTake, purchaseLotAvailable, saleReturnable, toCsv } from "@/lib/stock";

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
  it("csv escapes commas", () => {
    expect(toCsv([{ a: "x,y", b: 1 }])).toBe('a,b\n"x,y",1');
  });
});
