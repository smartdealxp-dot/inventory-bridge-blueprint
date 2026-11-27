import { describe, expect, it } from "vitest";
import { buildAnalytics } from "@/lib/analytics";

describe("analytics aggregation", () => {
  it("calculates net sales and purchases after returns for the selected dates", () => {
    const result = buildAnalytics(
      {
        sales: [
          {
            sale_date: "2026-01-03",
            qty: 4,
            price: 100,
            product_id: 1,
            customer_id: 7,
            product: { name: "Finished product" },
            customer: { name: "Customer A" },
          },
          { sale_date: "2025-12-30", qty: 20, price: 50 },
        ],
        purchases: [{ purchase_date: "2026-01-05", qty: 3, price: 50 }],
        salesReturns: [
          {
            created_at: "2026-01-08",
            return_qty: 1,
            price: 100,
            product_id: 1,
            customer_id: 7,
            product: { name: "Finished product" },
            customer: { name: "Customer A" },
          },
        ],
        purchaseReturns: [{ created_at: "2026-01-09", return_qty: 1, price: 50 }],
      },
      "2026-01-01",
      "2026-01-31",
    );

    expect(result.netSales).toBe(300);
    expect(result.netPurchases).toBe(100);
    expect(result.salesQuantity).toBe(4);
    expect(result.salesEntries).toBe(1);
    expect(result.months).toHaveLength(1);
    expect(result.months[0]).toMatchObject({ netSales: 300, netPurchases: 100 });
    expect(result.topProducts[0]).toMatchObject({
      name: "Finished product",
      quantity: 3,
      value: 300,
    });
    expect(result.topCustomers[0]).toMatchObject({ name: "Customer A", value: 300 });
  });
});
