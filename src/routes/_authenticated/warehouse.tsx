import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDownToLine, ArrowUpFromLine, Search, Undo2, Warehouse } from "lucide-react";
import { toast } from "sonner";
import { PageHeader, Panel } from "@/components/app-shell";
import { ScanBox } from "@/components/scan-box";
import { ProductScanDetails } from "@/components/product-scan-details";
import { ProductStockDetails, type StockDetailsProduct } from "@/components/product-stock-details";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useMe } from "@/hooks/use-me";
import { must, rowsOf, toOptions } from "@/lib/db";
import { pageHead } from "@/lib/meta";
import { packWeightLabel, qty, quantityLabel } from "@/lib/stock";
import {
  DEFAULT_WAREHOUSE_NAME,
  formatWarehouseNote,
  parseWarehouseNote,
  warehouseDisplayName,
  warehouseQtyChange,
} from "@/lib/warehouse";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/warehouse")({
  head: () =>
    pageHead(
      "Warehouse stock",
      "Record warehouse stock in and stock out with barcode scanning and separate warehouse records.",
    ),
  component: WarehousePage,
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

type Mode = "in" | "out";

function WarehousePage() {
  const qc = useQueryClient();
  const me = useMe();
  const canRecord = !!me.data?.canManage || !!me.data?.roles.includes("executive");
  const [mode, setMode] = useState<Mode>("in");
  const [warehouse, setWarehouse] = useState(() => {
    if (typeof window === "undefined") return DEFAULT_WAREHOUSE_NAME;
    return warehouseDisplayName(localStorage.getItem("warehouse:last"));
  });
  const [step, setStep] = useState("1");
  const [note, setNote] = useState("");
  const [productId, setProductId] = useState("");
  const [search, setSearch] = useState("");
  const [last, setLast] = useState<{ product: Found; change: number; after: number } | null>(null);
  const [detailProduct, setDetailProduct] = useState<StockDetailsProduct | null>(null);

  const products = useQuery({
    queryKey: ["products", "warehouse"],
    queryFn: async () => {
      const [list, stock] = await Promise.all([
        rowsOf(
          "products",
          "id,name,barcode,unit,quantity_unit,price,type,hsn_code,gst_rate,description,status,qty",
          (q) => q.eq("status", true).order("name"),
        ),
        rowsOf("product_stock", "product_id,current_qty"),
      ]);
      const by = new Map(stock.map((s) => [s.product_id, s.current_qty]));
      return list.map((p) => ({ ...p, current_qty: by.get(p.id) ?? 0 }));
    },
  });

  const recent = useQuery({
    queryKey: ["stock", "warehouse-movements"],
    queryFn: async () => {
      const [movements, stock] = await Promise.all([
        rowsOf(
          "stock_movements",
          "*, product:products(id,name,unit,quantity_unit,barcode,price,type,hsn_code,gst_rate,description,qty,created_at)",
          (q) =>
            q.eq("kind", "adjust").like("note", "WH|%").order("id", { ascending: false }).limit(50),
        ),
        rowsOf("product_stock", "product_id,current_qty"),
      ]);
      const currentQty = new Map(stock.map((item) => [item.product_id, Number(item.current_qty)]));
      return movements.map((movement) => ({
        ...movement,
        current_balance: currentQty.get(movement.product_id) ?? 0,
      }));
    },
  });

  const productOptions = useMemo(
    () => toOptions(products.data ?? [], (r) => `${r.name}${r.barcode ? ` · ${r.barcode}` : ""}`),
    [products.data],
  );
  const selectedProduct = (products.data ?? []).find((p) => String(p.id) === productId) as
    Found | undefined;
  const warehouseNames = useMemo(
    () =>
      [
        ...new Set(
          (recent.data ?? [])
            .map((m) => {
              const meta = parseWarehouseNote(m.note);
              return meta ? warehouseDisplayName(meta.warehouse) : null;
            })
            .filter(Boolean),
        ),
      ].sort(),
    [recent.data],
  );

  const refresh = () =>
    ["stock", "products", "dashboard"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));

  const record = useMutation({
    mutationFn: async (input: { code?: string; product?: Found | null }) => {
      const wh = warehouse.trim() || DEFAULT_WAREHOUSE_NAME;
      if (typeof window !== "undefined") localStorage.setItem("warehouse:last", wh);
      let product = input.product ?? null;
      if (!product && input.code) {
        const found = must(
          await supabase.rpc("find_product_by_barcode", { _code: input.code }),
        ) as Found[];
        product = found?.[0] ?? null;
        if (product) {
          const descriptions = await rowsOf("products", "description,qty,quantity_unit", (q) =>
            q.eq("id", product!.id).limit(1),
          );
          product.description = descriptions[0]?.description ?? null;
          product.qty = descriptions[0]?.qty ?? null;
          product.quantity_unit = descriptions[0]?.quantity_unit ?? "Nos";
        }
      }
      if (!product) {
        throw new Error(
          input.code
            ? `No product has barcode ${input.code}`
            : "Choose a product or scan a barcode.",
        );
      }
      let currentQty = Number(product.current_qty ?? NaN);
      if (!Number.isFinite(currentQty)) {
        const stock = await rowsOf("product_stock", "current_qty", (q) =>
          q.eq("product_id", product!.id).limit(1),
        );
        currentQty = Number(stock[0]?.current_qty ?? 0);
      }
      const change = warehouseQtyChange(mode, step);
      if (!change) throw new Error("Quantity must be more than zero.");
      must(
        await supabase.from("stock_movements").insert({
          product_id: product.id,
          qty_change: change,
          kind: "adjust",
          note: formatWarehouseNote({ warehouse: wh, direction: mode, note }),
        }),
      );
      return {
        product: { ...product, current_qty: currentQty },
        change,
        after: currentQty + change,
      };
    },
    onSuccess: (r) => {
      setLast(r);
      toast.success(
        `${r.product.name}: ${r.change > 0 ? "+" : ""}${quantityLabel(r.change, r.product.quantity_unit)}${packWeightLabel(Math.abs(r.change), r.product.qty, r.product.unit) ? ` (${r.change > 0 ? "+" : "−"}${packWeightLabel(Math.abs(r.change), r.product.qty, r.product.unit)})` : ""} in ${warehouse.trim() || DEFAULT_WAREHOUSE_NAME}`,
      );
      refresh();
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
      toast.success("Warehouse entry removed");
      refresh();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const filteredRecent = useMemo(() => {
    const s = search.trim().toLowerCase();
    if (!s) return recent.data ?? [];
    return (recent.data ?? []).filter((m) => {
      const meta = parseWarehouseNote(m.note);
      return `${meta?.warehouse ?? ""} ${meta?.note ?? ""} ${m.product?.name ?? ""} ${m.product?.barcode ?? ""}`
        .toLowerCase()
        .includes(s);
    });
  }, [recent.data, search]);

  if (me.data && !me.data.canWarehouse) {
    return (
      <Panel className="p-8 text-center text-sm text-muted-foreground">
        Your role does not have warehouse access.
      </Panel>
    );
  }

  return (
    <>
      <PageHeader
        title="Warehouse stock"
        description="Record warehouse stock in and stock out separately, with barcode scanning or manual product selection."
        actions={
          <div className="flex items-center gap-2 rounded-md border bg-card px-3 py-2 text-sm text-muted-foreground">
            <Warehouse className="size-4" />
            Separate warehouse records
          </div>
        }
      />
      {canRecord ? (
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
                <ArrowDownToLine className="size-4" /> Warehouse stock in (+)
              </Button>
              <Button
                type="button"
                size="lg"
                variant={mode === "out" ? "destructive" : "outline"}
                onClick={() => setMode("out")}
              >
                <ArrowUpFromLine className="size-4" /> Warehouse stock out (−)
              </Button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="warehouse-name">Warehouse / location</Label>
                <Input
                  id="warehouse-name"
                  list="warehouse-names"
                  placeholder="e.g. Jamshedpur warehouse"
                  value={warehouse}
                  onChange={(e) => setWarehouse(e.target.value)}
                />
                <datalist id="warehouse-names">
                  {warehouseNames.map((name) => (
                    <option key={name} value={name ?? ""} />
                  ))}
                </datalist>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="warehouse-step">Quantity</Label>
                <Input
                  id="warehouse-step"
                  type="number"
                  min="0"
                  step="any"
                  value={step}
                  onChange={(e) => setStep(e.target.value)}
                />
              </div>
              <div className="grid gap-1.5 sm:col-span-2">
                <Label htmlFor="warehouse-note">Reference / note (optional)</Label>
                <Input
                  id="warehouse-note"
                  placeholder="e.g. GRN, transfer, rack, issue slip"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </div>
            </div>

            <div className="grid gap-1.5">
              <Label>Scan barcode</Label>
              <ScanBox
                busy={record.isPending}
                placeholder="Scan barcode to record warehouse stock, or type and press Enter"
                onScan={(code) => record.mutate({ code })}
              />
              <p className="text-xs text-muted-foreground">
                Barcode scan records <strong>{mode === "in" ? "stock in" : "stock out"}</strong> of{" "}
                {qty(Number(step) || 0)} for{" "}
                <strong>{warehouse.trim() || DEFAULT_WAREHOUSE_NAME}</strong>.
              </p>
            </div>

            <div className="grid gap-3 rounded-md border p-3 sm:grid-cols-[1fr_auto] sm:items-end">
              <div className="grid gap-1.5">
                <Label>Manual product selection</Label>
                <Select value={productId} onValueChange={setProductId}>
                  <SelectTrigger aria-label="Warehouse product">
                    <SelectValue placeholder="Choose product" />
                  </SelectTrigger>
                  <SelectContent>
                    {productOptions.map((o) => (
                      <SelectItem key={o.value} value={o.value}>
                        {o.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button
                type="button"
                variant="outline"
                disabled={!productId || record.isPending}
                onClick={() => {
                  const product = (products.data ?? []).find((p) => String(p.id) === productId) as
                    Found | undefined;
                  if (product) record.mutate({ product });
                }}
              >
                Record {mode === "in" ? "in" : "out"}
              </Button>
              {selectedProduct && (
                <div className="sm:col-span-2">
                  <ProductScanDetails
                    product={{
                      name: selectedProduct.name ?? null,
                      barcode: selectedProduct.barcode ?? null,
                      price: selectedProduct.price ?? null,
                      unit: selectedProduct.unit ?? null,
                      quantity_unit: selectedProduct.quantity_unit ?? "Nos",
                      type: selectedProduct.type ?? null,
                      hsn_code: selectedProduct.hsn_code ?? null,
                      gst_rate: selectedProduct.gst_rate ?? null,
                      current_qty: selectedProduct.current_qty ?? null,
                      weight_per_unit: selectedProduct.qty ?? null,
                      description: selectedProduct.description ?? null,
                    }}
                  />
                </div>
              )}
            </div>
          </Panel>

          <Panel className="p-5">
            <div className="text-xs uppercase tracking-wider text-muted-foreground">
              Last warehouse entry
            </div>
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
                  {quantityLabel(last.change, last.product.quantity_unit)}
                  {packWeightLabel(Math.abs(last.change), last.product.qty, last.product.unit)
                    ? ` · ${packWeightLabel(Math.abs(last.change), last.product.qty, last.product.unit)}`
                    : ""}
                </div>
                <div className="text-sm text-muted-foreground">
                  {last.change > 0 ? "Added to" : "Removed from"}{" "}
                  {warehouse.trim() || DEFAULT_WAREHOUSE_NAME}
                </div>
              </div>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">
                Scan a barcode or record a product to see details here.
              </p>
            )}
          </Panel>
        </div>
      ) : (
        <Panel className="mb-4 p-4 text-sm text-muted-foreground">
          Warehouse is available in read-only mode for your role.
        </Panel>
      )}

      <Panel className="mt-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b p-3">
          <div className="text-sm font-semibold">Warehouse records</div>
          <div className="relative w-full max-w-xs">
            <Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
            <Input
              className="pl-8"
              placeholder="Search warehouse, product, barcode…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-muted/60 text-left text-xs uppercase tracking-wide text-muted-foreground">
                <th className="px-3 py-2 font-medium">Time</th>
                <th className="px-3 py-2 font-medium">Warehouse</th>
                <th className="px-3 py-2 font-medium">Type</th>
                <th className="px-3 py-2 font-medium">Product</th>
                <th className="px-3 py-2 font-medium">Barcode</th>
                <th className="px-3 py-2 text-right font-medium">Quantity</th>
                <th className="px-3 py-2 text-right font-medium">Current balance</th>
                <th className="px-3 py-2 font-medium">Reference</th>
                <th className="w-16" />
              </tr>
            </thead>
            <tbody>
              {recent.isLoading && (
                <tr>
                  <td colSpan={9} className="px-3 py-8 text-center text-muted-foreground">
                    Loading…
                  </td>
                </tr>
              )}
              {recent.error && (
                <tr>
                  <td colSpan={9} className="px-3 py-8 text-center text-destructive">
                    {(recent.error as Error).message}
                  </td>
                </tr>
              )}
              {!recent.isLoading && !filteredRecent.length && (
                <tr>
                  <td colSpan={9} className="px-3 py-8 text-center text-muted-foreground">
                    No warehouse records yet.
                  </td>
                </tr>
              )}
              {filteredRecent.map((m) => {
                const meta = parseWarehouseNote(m.note);
                const change = Number(m.qty_change);
                return (
                  <tr key={m.id} className="border-b last:border-0">
                    <td className="px-3 py-2 text-muted-foreground">
                      {new Date(m.created_at).toLocaleString("en-IN")}
                    </td>
                    <td className="px-3 py-2 font-medium">
                      {meta ? warehouseDisplayName(meta.warehouse) : "—"}
                    </td>
                    <td className="px-3 py-2">{change >= 0 ? "Stock in" : "Stock out"}</td>
                    <td className="px-3 py-2">
                      {m.product ? (
                        <Button
                          variant="link"
                          className="h-auto p-0 font-medium"
                          onClick={() =>
                            setDetailProduct({
                              id: m.product.id,
                              name: m.product.name,
                              unit: m.product.unit,
                              quantity_unit: m.product.quantity_unit,
                              barcode: m.product.barcode,
                              type: m.product.type,
                              qty: m.product.qty,
                              created_at: m.product.created_at,
                            })
                          }
                        >
                          {m.product.name}
                        </Button>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="num px-3 py-2">{m.product?.barcode ?? "—"}</td>
                    <td
                      className={`num px-3 py-2 text-right ${change >= 0 ? "text-success" : "text-destructive"}`}
                    >
                      {change > 0 ? "+" : ""}
                      {quantityLabel(change, m.product?.quantity_unit)}
                      {packWeightLabel(Math.abs(change), m.product?.qty, m.product?.unit)
                        ? ` · ${change > 0 ? "+" : "−"}${packWeightLabel(Math.abs(change), m.product?.qty, m.product?.unit)}`
                        : ""}
                    </td>
                    <td className="num px-3 py-2 text-right font-medium">
                      {quantityLabel(m.current_balance, m.product?.quantity_unit)}
                      {packWeightLabel(m.current_balance, m.product?.qty, m.product?.unit)
                        ? ` · ${packWeightLabel(m.current_balance, m.product?.qty, m.product?.unit)}`
                        : ""}
                    </td>
                    <td className="px-3 py-2 text-muted-foreground">{meta?.note || "—"}</td>
                    <td className="px-2 py-1 text-right">
                      {(me.data?.canManage ||
                        (me.data?.roles.includes("executive") &&
                          m.created_by === me.data?.user.id)) && (
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label="Remove warehouse entry"
                          onClick={() => undo.mutate(m.id)}
                        >
                          <Undo2 className="size-4" />
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>
      <Dialog open={!!detailProduct} onOpenChange={(isOpen) => !isOpen && setDetailProduct(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-6xl">
          <DialogHeader>
            <DialogTitle>Stock history · {detailProduct?.name ?? ""}</DialogTitle>
          </DialogHeader>
          {detailProduct && <ProductStockDetails product={detailProduct} />}
        </DialogContent>
      </Dialog>
    </>
  );
}
