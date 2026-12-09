import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ProductScanDetails } from "@/components/product-scan-details";

describe("ProductScanDetails", () => {
  it("shows scanned product details and inventory context", () => {
    render(
      <ProductScanDetails
        product={{
          name: "Almonds",
          barcode: "8901234567890",
          price: 125.5,
          unit: "kg",
          hsn_code: "0802",
          gst_rate: 5,
          available_qty: 2.5,
          packaging_qty: 12,
          status: true,
          batch_no: "LOT-24",
          description: "Premium grade",
        }}
      />,
    );

    expect(screen.getByRole("heading", { name: "Almonds" })).toBeInTheDocument();
    expect(screen.getByText("8901234567890")).toBeInTheDocument();
    expect(screen.getByText("₹ 125.50")).toBeInTheDocument();
    expect(screen.getByText("0802")).toBeInTheDocument();
    expect(screen.getByText("5%")).toBeInTheDocument();
    expect(screen.getByText("2.5 kg")).toBeInTheDocument();
    expect(screen.getByText("12 kg")).toBeInTheDocument();
    expect(screen.getByText("Active")).toBeInTheDocument();
    expect(screen.getByText("LOT-24")).toBeInTheDocument();
    expect(screen.getByText("Premium grade")).toBeInTheDocument();
  });
});
