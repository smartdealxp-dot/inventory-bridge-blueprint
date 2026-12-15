import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { FieldInput } from "@/components/crud-page";

describe("FieldInput", () => {
  it("allows manual selection without an embedded search field", async () => {
    Element.prototype.scrollIntoView = vi.fn();
    const set = vi.fn();
    const onPick = vi.fn();
    const option = { value: "12", label: "Widget", data: { quantity_unit: "Nos" } };

    render(
      <FieldInput
        field={{
          name: "product_id",
          label: "Product",
          type: "select",
          options: [option],
          onPick,
        }}
        values={{}}
        set={set}
      />,
    );

    fireEvent.click(screen.getByRole("combobox"));
    expect(screen.queryByRole("textbox", { name: "Search product" })).not.toBeInTheDocument();
    fireEvent.click(await screen.findByRole("option", { name: "Widget" }));

    await waitFor(() => {
      expect(set).toHaveBeenCalledWith({ product_id: "12" });
      expect(onPick).toHaveBeenCalledWith(option, set, { product_id: "12" });
    });
  });
});
