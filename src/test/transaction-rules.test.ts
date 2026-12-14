import { describe, expect, it } from "vitest";
import {
  addScannedSubProduct,
  labelCount,
  materialError,
  nextScannedQuantity,
  quantityError,
  subProductError,
  totalSubProductWeight,
  type SubProductLine,
} from "@/lib/transaction-rules";
import { totalPackWeight } from "@/lib/stock";

describe("transaction safeguards", () => {
  it("requires positive finite quantities", () => {
    expect(quantityError(0)).not.toBeNull();
    expect(quantityError(-2)).not.toBeNull();
    expect(quantityError(Infinity)).not.toBeNull();
    expect(quantityError(0.5)).toBeNull();
  });
  it("rejects quantities beyond availability", () => {
    expect(quantityError(11, 10)).not.toBeNull();
    expect(quantityError(10, 10)).toBeNull();
  });
  it("increments repeated scans and starts a new selection at one", () => {
    expect(nextScannedQuantity("product-1", "product-1", "2")).toBe(3);
    expect(nextScannedQuantity("product-1", "product-2", "2")).toBe(1);
    expect(nextScannedQuantity("", "product-1", "")).toBe(1);
  });
  it("adds one product's per-unit weight for each repeated scan", () => {
    const once = nextScannedQuantity("", "product-1", "");
    const twice = nextScannedQuantity("product-1", "product-1", once);
    const thrice = nextScannedQuantity("product-1", "product-1", twice);
    expect([once, twice, thrice]).toEqual([1, 2, 3]);
    expect([once, twice, thrice].map((quantity) => totalPackWeight(quantity, 25))).toEqual([
      25, 50, 75,
    ]);
  });
  it("uses whole label counts up to the existing 500 limit", () => {
    expect(labelCount(2.9)).toBe(2);
    expect(labelCount(501)).toBe(500);
    expect(labelCount(-1)).toBe(0);
    expect(labelCount(Infinity)).toBe(0);
  });
  it("checks combined usage of repeated lots", () => {
    const lots = [{ value: "1", available: 10 }];
    expect(
      materialError(
        [
          { purchase_id: "1", used_qty: "6" },
          { purchase_id: "1", used_qty: "5" },
        ],
        lots,
      ),
    ).not.toBeNull();
    expect(
      materialError(
        [
          { purchase_id: "1", used_qty: "6" },
          { purchase_id: "1", used_qty: "4" },
        ],
        lots,
      ),
    ).toBeNull();
  });
  it("does not silently discard incomplete raw material entries", () => {
    expect(materialError([{ purchase_id: "", used_qty: "5" }], [])).not.toBeNull();
    expect(materialError([], [])).not.toBeNull();
  });

  it("increments only the scanned sub-product and preserves its weight", () => {
    const first = addScannedSubProduct([], {
      id: 7,
      name: "Plastic cap",
      barcode: "CAP1",
      unit: "pcs",
    });
    const withWeight = [{ ...first[0]!, weight: "0.25" }];
    const second = addScannedSubProduct(withWeight, {
      id: 7,
      name: "Plastic cap",
      barcode: "CAP1",
      unit: "pcs",
    });
    expect(second).toHaveLength(1);
    expect(second[0]?.qty).toBe("2");
    expect(second[0]?.weight).toBe("0.25");
  });

  it("calculates total weight from manual or scanned quantity and per-unit weight", () => {
    expect(totalSubProductWeight("2", "25")).toBe(50);
    expect(totalSubProductWeight(3, 30)).toBe(90);
    expect(totalSubProductWeight("", "25")).toBe(0);
  });

  it("requires a linked stock product, name and positive quantity", () => {
    const line: SubProductLine = {
      product_id: "",
      name: "",
      barcode: "",
      qty: "0",
      unit: "pcs",
      weight: "0",
      weight_unit: "kg",
    };
    expect(subProductError([line], [])).not.toBeNull();
    expect(
      subProductError(
        [{ ...line, product_id: "7", name: "Cap", qty: "1" }],
        [{ id: "7", available: 2 }],
      ),
    ).toBeNull();
  });

  it("rejects negative weight and combined sub-product usage above stock", () => {
    const line: SubProductLine = {
      product_id: "7",
      name: "Cap",
      barcode: "CAP1",
      qty: "2",
      unit: "pcs",
      weight: "0",
      weight_unit: "kg",
    };
    expect(
      subProductError([{ ...line, weight: "-1" }], [{ id: "7", available: 10 }]),
    ).not.toBeNull();
    expect(subProductError([line, line], [{ id: "7", available: 3 }])).not.toBeNull();
    expect(subProductError([line, line], [{ id: "7", available: 4 }])).toBeNull();
  });
});
