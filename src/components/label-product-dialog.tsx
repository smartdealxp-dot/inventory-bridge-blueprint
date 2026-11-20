import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { must } from "@/lib/db";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { FieldInput, type Field, type Values } from "@/components/crud-page";

export function LabelProductDialog({ onAdded }: { onAdded: (id: number) => void }) {
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<Values>({ type: "sales", price: 0 });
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
    { name: "unit", label: "Unit", type: "text" },
    { name: "price", label: "Price", type: "number" },
    { name: "barcode", label: "Barcode (optional)", type: "text" },
    { name: "hsn_code", label: "HSN code", type: "text" },
  ];
  const save = useMutation({
    mutationFn: async () => {
      if (!String(values.name ?? "").trim()) throw new Error("Enter a product name.");
      if (!Number.isFinite(Number(values.price)) || Number(values.price) < 0)
        throw new Error("Enter a valid price.");
      return must(
        await supabase
          .from("products")
          .insert({
            name: String(values.name).trim(),
            type: values.type,
            unit: values.unit || null,
            price: Number(values.price),
            barcode: String(values.barcode ?? "").trim() || null,
            hsn_code: values.hsn_code || null,
            status: true,
            qty: 0,
          })
          .select("id")
          .single(),
      );
    },
    onSuccess: (product) => {
      if (!product) return;
      qc.invalidateQueries({ queryKey: ["products"] });
      qc.invalidateQueries({ queryKey: ["lookups"] });
      onAdded(product.id);
      setOpen(false);
      toast.success("Product added and selected for labels");
    },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <>
      <Button
        variant="outline"
        onClick={() => {
          setValues({ type: "sales", price: 0 });
          setOpen(true);
        }}
      >
        <Plus className="size-4" /> Add product
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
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
