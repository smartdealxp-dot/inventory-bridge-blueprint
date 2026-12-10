import { describe, expect, it } from "vitest";
import { canAccessPath, isExecutiveOnly } from "@/lib/access";

describe("Executive access", () => {
  it("allows an Executive-only user to access Warehouse and Reports", () => {
    const roles = ["executive"] as const;
    expect(isExecutiveOnly([...roles])).toBe(true);
    expect(canAccessPath([...roles], "/warehouse")).toBe(true);
    expect(canAccessPath([...roles], "/reports")).toBe(true);
    expect(canAccessPath([...roles], "/reports/stock")).toBe(true);
    expect(canAccessPath([...roles], "/account")).toBe(false);
    expect(canAccessPath([...roles], "/dashboard")).toBe(false);
    expect(canAccessPath([...roles], "/production")).toBe(false);
    expect(canAccessPath([...roles], "/invoices")).toBe(false);
    expect(canAccessPath([...roles], "/warehouse/1")).toBe(false);
  });

  it("allows regular Users to view their assigned operational modules", () => {
    const roles = ["user"] as const;
    for (const path of ["/warehouse", "/production", "/products", "/purchases"])
      expect(canAccessPath([...roles], path)).toBe(true);
    expect(canAccessPath([...roles], "/sales")).toBe(false);
    expect(canAccessPath([...roles], "/tally")).toBe(false);
    expect(canAccessPath([...roles], "/invoices/1")).toBe(true);
  });

  it("allows Store Managers all operational routes except admin and Tally routes", () => {
    const roles = ["store_manager"] as const;
    expect(canAccessPath([...roles], "/production")).toBe(true);
    expect(canAccessPath([...roles], "/sales")).toBe(true);
    expect(canAccessPath([...roles], "/tally")).toBe(false);
    expect(canAccessPath([...roles], "/business")).toBe(false);
    expect(canAccessPath([...roles], "/users")).toBe(false);
  });

  it("does not restrict admins or store managers who also have Executive", () => {
    expect(canAccessPath(["executive", "admin"], "/production")).toBe(true);
    expect(canAccessPath(["executive", "store_manager"], "/purchases")).toBe(true);
  });
});
