import { describe, expect, it } from "vitest";
import {
  formatWarehouseNote,
  isWarehouseMovement,
  parseWarehouseNote,
  warehouseDisplayName,
  warehouseQtyChange,
} from "@/lib/warehouse";

describe("warehouse movement notes", () => {
  it("formats and parses warehouse stock-in notes", () => {
    const note = formatWarehouseNote({ warehouse: "Main", direction: "in", note: "Gate 2" });
    expect(note).toBe("WH|Jamshedpur warehouse|IN|Gate 2");
    expect(parseWarehouseNote(note)).toEqual({
      warehouse: "Jamshedpur warehouse",
      direction: "in",
      note: "Gate 2",
    });
  });

  it("formats and parses warehouse stock-out notes", () => {
    const note = formatWarehouseNote({ warehouse: "Godown B", direction: "out", note: "" });
    expect(parseWarehouseNote(note)).toEqual({ warehouse: "Godown B", direction: "out", note: "" });
  });

  it("keeps warehouse data separate from regular movement notes", () => {
    expect(isWarehouseMovement("WH|Main|IN|ref")).toBe(true);
    expect(isWarehouseMovement("counted")).toBe(false);
    expect(isWarehouseMovement(null)).toBe(false);
  });

  it("renames the legacy Main warehouse for display", () => {
    expect(warehouseDisplayName("Main")).toBe("Jamshedpur warehouse");
    expect(warehouseDisplayName("Godown B")).toBe("Godown B");
  });

  it("returns signed quantity changes for stock in and out", () => {
    expect(warehouseQtyChange("in", 5)).toBe(5);
    expect(warehouseQtyChange("out", 5)).toBe(-5);
    expect(warehouseQtyChange("out", -3)).toBe(-3);
  });
});
