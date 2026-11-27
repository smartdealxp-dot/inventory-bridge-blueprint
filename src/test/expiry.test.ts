import { describe, expect, it } from "vitest";
import { expiryStatus } from "@/lib/expiry";

describe("expiry status", () => {
  const today = new Date(2026, 10, 27);

  it("marks past dates expired and dates within 30 days as soon", () => {
    expect(expiryStatus("2026-11-26", today)).toBe("expired");
    expect(expiryStatus("2026-11-27", today)).toBe("soon");
    expect(expiryStatus("2026-12-27", today)).toBe("soon");
    expect(expiryStatus("2026-12-28", today)).toBeNull();
  });

  it("ignores missing and invalid dates", () => {
    expect(expiryStatus(null, today)).toBeNull();
    expect(expiryStatus("not-a-date", today)).toBeNull();
    expect(expiryStatus("2026-02-30", today)).toBeNull();
  });
});
