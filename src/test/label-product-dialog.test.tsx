import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { LabelProductDialog } from "@/components/label-product-dialog";

describe("LabelProductDialog", () => {
  it("allows entering a custom count unit", () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <LabelProductDialog onAdded={vi.fn()} autoOpen />
      </QueryClientProvider>,
    );

    const countUnit = screen.getByRole("textbox", { name: /Count unit/ });
    expect(countUnit).toHaveValue("");
    fireEvent.change(countUnit, { target: { value: "Box" } });

    expect(countUnit).toHaveValue("Box");
  });
});
