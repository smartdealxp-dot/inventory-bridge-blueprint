import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { insertAndReturn } from "@/lib/db";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { FieldInput, type Field, type Values } from "@/components/crud-page";

export function LabelProductDialog({
  onAdded,
  initialType = "sales",
  initialBarcode = "",
  autoOpen = false,
  onClose,
}: {
  onAdded: (id: number, product?: Values) => void;
  initialType?: "purchase" | "sales";
  initialBarcode?: string;
  autoOpen?: boolean;
  onClose?: () => void;
}) {
  const [open, setOpen] = useState(autoOpen);
  const [values, setValues] = useState<Values>({
    type: initialType,
    price: 0,
    barcode: initialBarcode,
    qty: 0,
    unit: "KG",
    quantity_unit: "Nos",
  });
  const qc = useQueryClient();
  const fields: Field[] = [
    { name: "name", label: "Product name", type: "text", required: true },
    {
      name: "type",
      label: "Product type",
      type: "select",
      required: true,
      options: [
        { value: "purchase", label: "Raw material" },
        { value: "sales", label: "Finished good" },
      ],
    },
    {
      name: "quantity_unit",
      label: "Count unit",
      type: "select",
      required: true,
      options: [{ value: "Nos", label: "Nos" }],
    },
    { name: "qty", label: "Weight per unit", type: "number", min: 0 },
    {
      name: "unit",
      label: "Weight unit",
      type: "select",
      required: true,
      options: [
        { value: "KG", label: "kg" },
        { value: "GM", label: "g" },
      ],
    },
    { name: "price", label: "Price", type: "number" },
    { name: "barcode", label: "Barcode (optional)", type: "text" },
    { name: "hsn_code", label: "HSN code", type: "text" },
  ];
  const save = useMutation({
    mutationFn: async () => {
      if (!String(values.name ?? "").trim()) throw new Error("Enter a product name.");
      if (!Number.isFinite(Number(values.price)) || Number(values.price) < 0)
        throw new Error("Enter a valid price.");
      if (values.qty !== "" && values.qty != null && Number(values.qty) < 0)
        throw new Error("Weight per unit cannot be negative.");
      if (!values.unit) throw new Error("Choose a weight unit.");
      if (!values.quantity_unit) throw new Error("Choose a count unit.");
      const product = await insertAndReturn("products", {
        name: String(values.name).trim(),
        type: values.type,
        quantity_unit: values.quantity_unit,
        unit: values.unit || null,
        price: Number(values.price),
        barcode: String(values.barcode ?? "").trim() || null,
        hsn_code: values.hsn_code || null,
        status: true,
        qty: Number(values.qty ?? 0),
      });
      if (!product) throw new Error("Product could not be created.");
      return product;
    },
    onSuccess: (product) => {
      qc.invalidateQueries({ queryKey: ["products"] });
      qc.invalidateQueries({ queryKey: ["lookups"] });
      onAdded(product.id, product);
      setOpen(false);
      toast.success(
        initialType === "purchase"
          ? "Raw material added; enter its supplier and purchase details."
          : "Product added and selected for labels",
      );
    },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <>
      {!autoOpen && (
        <Button
          variant="outline"
          onClick={() => {
            setValues({
              type: initialType,
              price: 0,
              barcode: initialBarcode,
              qty: 0,
              unit: "KG",
              quantity_unit: "Nos",
            });
            setOpen(true);
          }}
        >
          <Plus className="size-4" /> Add product
        </Button>
      )}
      <Dialog
        open={open}
        onOpenChange={(isOpen) => {
          setOpen(isOpen);
          if (!isOpen) onClose?.();
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add product & barcode</DialogTitle>
          </DialogHeader>
          <form
            className="grid gap-4 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              save.mutate();
            }}
          >
            {fields.map((field) => (
              <FieldInput
                key={field.name}
                field={field}
                values={values}
                set={(patch) => setValues((v: Values) => ({ ...v, ...patch }))}
                locked={initialType === "purchase" && field.name === "type"}
              />
            ))}
            <DialogFooter className="sm:col-span-2">
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button disabled={save.isPending}>
                {save.isPending ? "Saving…" : "Add product"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
