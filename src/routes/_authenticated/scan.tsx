import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDownToLine, ArrowUpFromLine, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { PageHeader, Panel } from "@/components/app-shell";
import { ScanBox } from "@/components/scan-box";
import { ProductScanDetails } from "@/components/product-scan-details";
import { LabelProductDialog } from "@/components/label-product-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useMe } from "@/hooks/use-me";
import { must, rowsOf } from "@/lib/db";
import { scanChange } from "@/lib/barcode";
import { packWeightLabel, qty, quantityLabel } from "@/lib/stock";
import { pageHead } from "@/lib/meta";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/scan")({
  head: () => pageHead("Barcode stock", "Scan barcodes to add or remove stock."),
  component: ScanPage,
});

type Found = {
  id: number;
  name: string;
  unit: string | null;
  quantity_unit: string;
  barcode: string;
  current_qty: number;
  qty: number | null;
  price: number | null;
  type: string | null;
  hsn_code: string | null;
  gst_rate: number | null;
  description: string | null;
};

function ScanPage() {
  const qc = useQueryClient();
  const me = useMe();
  const [mode, setMode] = useState<"in" | "out">("in");
  const [step, setStep] = useState("1");
  const [note, setNote] = useState("");
  const [last, setLast] = useState<{ product: Found; change: number; after: number } | null>(null);
  const [unknownBarcode, setUnknownBarcode] = useState<string | null>(null);

  const recent = useQuery({
    queryKey: ["stock", "scans"],
    queryFn: async () => {
      const [movements, stock] = await Promise.all([
        rowsOf(
          "stock_movements",
          "*, product:products(id,name,unit,quantity_unit,barcode,price,type,hsn_code,gst_rate,description,qty)",
          (q) => q.in("kind", ["scan_in", "scan_out"]).order("id", { ascending: false }).limit(30),
        ),
        rowsOf("product_stock", "product_id,current_qty"),
      ]);
      const currentQty = new Map(stock.map((item) => [item.product_id, Number(item.current_qty)]));
      return movements.map((movement) => ({
        ...movement,
        product: movement.product
          ? {
              ...movement.product,
              current_qty: currentQty.get(movement.product_id) ?? 0,
            }
          : null,
      }));
    },
  });

  const scan = useMutation({
    mutationFn: async (code: string) => {
      const found = must(await supabase.rpc("find_product_by_barcode", { _code: code })) as Found[];
      const product = found?.[0];
      if (!product) return { unknownBarcode: code };
      const descriptions = await rowsOf("products", "description,qty,quantity_unit", (q) =>
        q.eq("id", product.id).limit(1),
      );
      product.description = descriptions[0]?.description ?? null;
      product.qty = descriptions[0]?.qty ?? null;
      product.quantity_unit = descriptions[0]?.quantity_unit ?? "Nos";
      const change = scanChange(mode, step);
      if (!change) throw new Error("Quantity per scan must be more than zero");
      must(
        await supabase.from("stock_movements").insert({
          product_id: product.id,
          qty_change: change,
          kind: mode === "in" ? "scan_in" : "scan_out",
          note: note.trim() || null,
        }),
      );
      return { product, change, after: Number(product.current_qty) + change };
    },
    onSuccess: (r) => {
      if ("unknownBarcode" in r) {
        setUnknownBarcode(r.unknownBarcode);
        toast.info("Barcode not found. Add it as a raw material to continue in Purchases.");
        return;
      }
      setLast(r);
      const changedWeight = packWeightLabel(Math.abs(r.change), r.product.qty, r.product.unit);
      toast.success(
        `${r.product.name}: ${r.change > 0 ? "+" : ""}${quantityLabel(r.change, r.product.quantity_unit)}${changedWeight ? ` (${r.change > 0 ? "+" : "−"}${changedWeight})` : ""} → ${quantityLabel(r.after, r.product.quantity_unit)} in stock`,
      );
      ["stock", "products", "dashboard"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
    },
    onError: (e: Error) => {
      navigator.vibrate?.([60, 60, 60]);
      toast.error(e.message);
    },
  });

  const undo = useMutation({
    mutationFn: async (id: number) =>
      must(await supabase.from("stock_movements").delete().eq("id", id)),
    onSuccess: () => {
      toast.success("Scan undone");
      ["stock", "products", "dashboard"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (me.data && !me.data.canManage) {
    return (
      <Panel className="p-8 text-center text-sm text-muted-foreground">
        Only admins and store managers can change stock.
      </Panel>
    );
  }

  return (
    <>
      <PageHeader
        title="Barcode stock"
        description="Use a USB / Bluetooth scanner or the phone camera. Every scan updates stock straight away."
      />
      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <Panel className="space-y-5 p-5">
          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              size="lg"
              variant={mode === "in" ? "default" : "outline"}
              className={
                mode === "in" ? "bg-success text-success-foreground hover:bg-success/90" : ""
              }
              onClick={() => setMode("in")}
            >
              <ArrowDownToLine className="size-4" /> Stock in (+)
            </Button>
            <Button
              type="button"
              size="lg"
              variant={mode === "out" ? "destructive" : "outline"}
              onClick={() => setMode("out")}
            >
              <ArrowUpFromLine className="size-4" /> Stock out (−)
            </Button>
          </div>
          <div className="grid gap-3 sm:grid-cols-[140px_1fr]">
            <div className="grid gap-1.5">
              <Label htmlFor="step">Qty per scan</Label>
              <Input
                id="step"
                type="number"
                min="0"
                step="any"
                value={step}
                onChange={(e) => setStep(e.target.value)}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="note">Note (optional)</Label>
              <Input
                id="note"
                placeholder="e.g. Godown 2, damaged, counted"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label>Scan barcode</Label>
            <ScanBox onScan={(c) => scan.mutate(c)} busy={scan.isPending} />
            <p className="text-xs text-muted-foreground">
              Scanner ready — just scan. Mode is{" "}
              <strong>{mode === "in" ? "adding" : "removing"}</strong> {qty(Number(step) || 0)} per
              scan.
            </p>
          </div>
        </Panel>
        <Panel className="p-5">
          <div className="text-xs uppercase tracking-wider text-muted-foreground">Last scan</div>
          {last ? (
            <div className="mt-3 space-y-3">
              <ProductScanDetails
                product={{
                  ...last.product,
                  current_qty: last.after,
                  weight_per_unit: last.product.qty,
                  quantity_unit: last.product.quantity_unit,
                }}
              />
              <div
                className={`num text-3xl font-bold ${last.change > 0 ? "text-success" : "text-destructive"}`}
              >
                {last.change > 0 ? "+" : ""}
                {qty(last.change)}
                {packWeightLabel(Math.abs(last.change), last.product.qty, last.product.unit)
                  ? ` · ${packWeightLabel(Math.abs(last.change), last.product.qty, last.product.unit)}`
                  : ""}
              </div>
              <div className="text-sm text-muted-foreground">Stock change from this scan</div>
            </div>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">Nothing scanned yet.</p>
          )}
        </Panel>
      </div>

      <Panel className="mt-4">
        <div className="border-b p-3 text-sm font-semibold">Recent scans</div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-muted/60 text-left text-xs uppercase tracking-wide text-muted-foreground">
                <th className="px-3 py-2 font-medium">Time</th>
                <th className="px-3 py-2 font-medium">Product</th>
                <th className="px-3 py-2 font-medium">Barcode</th>
                <th className="px-3 py-2 text-right font-medium">Change</th>
                <th className="px-3 py-2 font-medium">Note</th>
                <th className="w-16" />
              </tr>
            </thead>
            <tbody>
              {(recent.data ?? []).length === 0 && (
                <tr>
                  <td colSpan={6} className="px-3 py-8 text-center text-muted-foreground">
                    No scans yet.
                  </td>
                </tr>
              )}
              {(recent.data ?? []).map((m) => (
                <tr key={m.id} className="border-b last:border-0">
                  <td className="px-3 py-2 text-muted-foreground">
                    {new Date(m.created_at).toLocaleString("en-IN")}
                  </td>
                  <td className="px-3 py-2 font-medium">
                    <Button
                      variant="link"
                      className="h-auto p-0 font-medium"
                      onClick={() =>
                        m.product &&
                        setLast({
                          product: m.product as Found,
                          change: Number(m.qty_change),
                          after: Number(m.product.current_qty),
                        })
                      }
                    >
                      {m.product?.name}
                    </Button>
                  </td>
                  <td className="num px-3 py-2">{m.product?.barcode}</td>
                  <td
                    className={`num px-3 py-2 text-right ${Number(m.qty_change) > 0 ? "text-success" : "text-destructive"}`}
                  >
                    {Number(m.qty_change) > 0 ? "+" : ""}
                    {quantityLabel(m.qty_change, m.product?.quantity_unit)}
                    {packWeightLabel(
                      Math.abs(Number(m.qty_change)),
                      m.product?.qty,
                      m.product?.unit,
                    )
                      ? ` · ${Number(m.qty_change) > 0 ? "+" : "−"}${packWeightLabel(Math.abs(Number(m.qty_change)), m.product?.qty, m.product?.unit)}`
                      : ""}
                  </td>
                  <td className="px-3 py-2 text-muted-foreground">{m.note ?? ""}</td>
                  <td className="px-2 py-1 text-right">
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label="Undo scan"
                      onClick={() => undo.mutate(m.id)}
                    >
                      <Undo2 className="size-4" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
      {unknownBarcode && (
        <LabelProductDialog
          key={unknownBarcode}
          autoOpen
          initialType="purchase"
          initialBarcode={unknownBarcode}
          onAdded={(_, product) => {
            setUnknownBarcode(null);
            ["products", "lookups"].forEach((key) => qc.invalidateQueries({ queryKey: [key] }));
            toast.success(
              `${product?.name ?? "Raw material"} added. Enter supplier, lot and quantity in Purchases.`,
            );
          }}
          onClose={() => setUnknownBarcode(null)}
        />
      )}
    </>
  );
}
