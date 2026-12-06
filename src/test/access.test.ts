import { describe, expect, it } from "vitest";
import { canAccessPath, isExecutiveOnly } from "@/lib/access";

describe("Executive access", () => {
  it("allows only Warehouse, Reports and Account for an Executive-only user", () => {
    const roles = ["executive"] as const;
    expect(isExecutiveOnly([...roles])).toBe(true);
    expect(canAccessPath([...roles], "/warehouse")).toBe(true);
    expect(canAccessPath([...roles], "/reports")).toBe(true);
    expect(canAccessPath([...roles], "/account")).toBe(true);
    expect(canAccessPath([...roles], "/dashboard")).toBe(false);
    expect(canAccessPath([...roles], "/production")).toBe(false);
    expect(canAccessPath([...roles], "/invoices")).toBe(false);
    expect(canAccessPath([...roles], "/warehouse/1")).toBe(false);
  });

  it("does not restrict admins or store managers who also have Executive", () => {
    expect(canAccessPath(["executive", "admin"], "/production")).toBe(true);
    expect(canAccessPath(["executive", "store_manager"], "/purchases")).toBe(true);
  });
});
