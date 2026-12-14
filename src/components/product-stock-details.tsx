import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useMe } from "@/hooks/use-me";
import { must, rowsOf } from "@/lib/db";
import { packWeightLabel, qty, quantityLabel } from "@/lib/stock";
import { supabase } from "@/integrations/supabase/client";

export type StockDetailsProduct = {
  id: number;
  name: string;
  quantity_unit?: string | null;
  unit?: string | null;
  type?: string | null;
  barcode?: string | null;
  current_qty?: number | string | null;
  qty?: number | string | null;
  opening_qty?: number | string | null;
  created_at?: string | null;
};

type ProductionBatchDetail = {
  id: number;
  batch_no?: string | null;
  manufactured_on?: string | null;
  created_at?: string | null;
  qty: number | string;
  unit?: string | null;
  operator_name?: string | null;
  customer?: { name?: string | null } | null;
  product?: { name?: string | null; quantity_unit?: string | null } | null;
  production_materials?: {
    id: number;
    used_qty: number | string;
    product?: {
      name?: string | null;
      qty?: number | string | null;
      unit?: string | null;
      quantity_unit?: string | null;
    } | null;
    purchase?: { batch_no?: string | null; unit?: string | null } | null;
  }[];
  production_subproducts?: {
    id: number;
    name: string;
    qty: number | string;
    unit?: string | null;
    weight?: number | string;
    weight_unit?: string | null;
    stock_product?: { name?: string | null } | null;
  }[];
};

type ProductionUsageRow = {
  id: number;
  purchase_id: number;
  production_id: number;
  used_qty: number | string;
  created_at: string;
  purchase?: { batch_no?: string | null; unit?: string | null } | null;
  production?: ProductionBatchDetail | null;
};

function dateTime(value?: string | null) {
  return value ? new Date(value).toLocaleString("en-IN") : "—";
}

function movementLabel(kind: string) {
  return kind.replace(/_/g, " ");
}

export function ProductStockDetails({
  product,
  allowManualStockIn = false,
}: {
  product: StockDetailsProduct;
  allowManualStockIn?: boolean;
}) {
  const qc = useQueryClient();
  const me = useMe();
  const [manualQty, setManualQty] = useState("");
  const canManuallyAddStock = allowManualStockIn && !!me.data?.canManage;
  const addStock = useMutation({
    mutationFn: async () => {
      const quantity = Number(manualQty);
      if (!Number.isFinite(quantity) || quantity <= 0) {
        throw new Error("Enter a quantity greater than zero.");
      }
      must(
        await supabase.from("stock_movements").insert({
          product_id: product.id,
          qty_change: quantity,
          kind: "adjust",
          note: "Manual product stock-in",
        }),
      );
      return quantity;
    },
    onSuccess: (quantity) => {
      setManualQty("");
      toast.success(
        `Added ${quantityLabel(quantity, product.quantity_unit)}${packWeightLabel(quantity, product.qty, product.unit) ? ` · ${packWeightLabel(quantity, product.qty, product.unit)}` : ""} to stock.`,
      );
      ["products", "stock", "dashboard", "reports"].forEach((key) =>
        qc.invalidateQueries({ queryKey: [key] }),
      );
      qc.invalidateQueries({ queryKey: ["stock-history", product.id] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const history = useQuery({
    queryKey: ["stock-history", product.id],
    queryFn: async () => {
      const [purchases, lots, productionUsage, producedBatches, movements, stock] =
        await Promise.all([
          rowsOf(
            "purchases",
            "id,batch_no,invoice_no,qty,unit,purchase_date,created_at,supplier:suppliers(name)",
            (q) => q.eq("product_id", product.id).order("created_at", { ascending: false }),
          ),
          rowsOf("purchase_stock", "*", (q) => q.eq("product_id", product.id)),
          rowsOf(
            "production_materials",
            "id,purchase_id,production_id,used_qty,created_at,purchase:purchases(batch_no,unit),production:productions(id,batch_no,manufactured_on,qty,unit,operator_name,customer:customers(name),product:products(name,quantity_unit),production_materials(id,used_qty,product:products(name,qty,unit,quantity_unit),purchase:purchases(batch_no,unit)),production_subproducts(id,name,qty,unit,weight,weight_unit,stock_product:products(name)))",
            (q) => q.eq("product_id", product.id).order("created_at", { ascending: false }),
          ) as Promise<ProductionUsageRow[]>,
          rowsOf(
            "productions",
            "id,batch_no,manufactured_on,created_at,qty,unit,operator_name,customer:customers(name),product:products(name,quantity_unit),production_materials(id,used_qty,product:products(name,qty,unit,quantity_unit),purchase:purchases(batch_no,unit)),production_subproducts(id,name,qty,unit,weight,weight_unit,stock_product:products(name))",
            (q) => q.eq("product_id", product.id).order("manufactured_on", { ascending: false }),
          ) as Promise<ProductionBatchDetail[]>,
          rowsOf(
            "stock_movements",
            "id,qty_change,kind,note,created_at,production:productions(batch_no)",
            (q) => q.eq("product_id", product.id).order("created_at", { ascending: false }),
          ),
          rowsOf("product_stock", "current_qty", (q) => q.eq("product_id", product.id).limit(1)),
        ]);
      const batchIds = [
        ...new Set([
          ...productionUsage.map((usage) => Number(usage.production_id)),
          ...producedBatches.map((batch) => batch.id),
        ]),
      ];
      const productionStock = batchIds.length
        ? await rowsOf(
            "production_stock",
            "production_id,available_qty,sold_qty,returned_qty",
            (q) => q.in("production_id", batchIds),
          )
        : [];
      return {
        purchases,
        lotsById: new Map(lots.map((lot) => [lot.purchase_id, lot])),
        productionUsage,
        producedBatches,
        productionStockById: new Map(productionStock.map((batch) => [batch.production_id, batch])),
        movements,
        currentQty: stock[0]?.current_qty ?? product.current_qty ?? 0,
      };
    },
  });

  const stockUnit = product.unit ?? "";
  const isRawMaterial = product.type === "purchase" || product.type?.toLowerCase().includes("raw");

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-md border bg-muted/30 p-3">
        <div>
          <h3 className="font-semibold">{product.name}</h3>
          <p className="text-xs text-muted-foreground">
            {isRawMaterial ? "Raw material" : "Finished good"}
            {product.barcode ? ` · Barcode ${product.barcode}` : ""}
          </p>
        </div>
        <div className="text-right">
          <p className="text-xs text-muted-foreground">Current stock</p>
          <p className="num text-lg font-bold">
            {quantityLabel(history.data?.currentQty ?? product.current_qty, product.quantity_unit)}
            {packWeightLabel(
              history.data?.currentQty ?? product.current_qty,
              product.qty,
              stockUnit,
            )
              ? ` · ${packWeightLabel(history.data?.currentQty ?? product.current_qty, product.qty, stockUnit)}`
              : ""}
          </p>
        </div>
      </div>

      {canManuallyAddStock && (
        <form
          className="flex flex-wrap items-end gap-3 rounded-md border p-3"
          onSubmit={(event) => {
            event.preventDefault();
            addStock.mutate();
          }}
        >
          <div className="grid min-w-48 flex-1 gap-1.5">
            <Label htmlFor={`manual-stock-${product.id}`}>
              Add stock manually ({product.quantity_unit ?? "Nos"})
            </Label>
            <Input
              id={`manual-stock-${product.id}`}
              type="number"
              min="0.001"
              step="any"
              value={manualQty}
              onChange={(event) => setManualQty(event.target.value)}
              placeholder="Enter quantity"
            />
            {packWeightLabel(manualQty, product.qty, product.unit) && (
              <p className="text-xs text-muted-foreground">
                Weight to add: {packWeightLabel(manualQty, product.qty, product.unit)}
              </p>
            )}
          </div>
          <Button type="submit" disabled={addStock.isPending}>
            {addStock.isPending ? "Adding…" : "Add stock"}
          </Button>
        </form>
      )}

      {history.isLoading && (
        <p className="py-4 text-center text-sm text-muted-foreground">Loading stock history…</p>
      )}
      {history.error && (
        <p className="py-4 text-center text-sm text-destructive">
          Could not load stock history: {(history.error as Error).message}
        </p>
      )}
      {history.data && (
        <>
          <section className="space-y-2">
            <h4 className="text-sm font-semibold">Production batches for this product</h4>
            <div className="overflow-x-auto rounded-md border">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/60 text-left text-xs uppercase text-muted-foreground">
                    <th className="px-3 py-2 font-medium">Recorded at</th>
                    <th className="px-3 py-2 font-medium">Manufactured at</th>
                    <th className="px-3 py-2 font-medium">Batch</th>
                    <th className="px-3 py-2 font-medium">Operator / customer</th>
                    <th className="px-3 py-2 text-right font-medium">Produced</th>
                    <th className="px-3 py-2 text-right font-medium">Remaining</th>
                    <th className="px-3 py-2 font-medium">Details</th>
                  </tr>
                </thead>
                <tbody>
                  {!history.data.producedBatches.length && (
                    <tr>
                      <td colSpan={7} className="px-3 py-5 text-center text-muted-foreground">
                        No production batches recorded for this product.
                      </td>
                    </tr>
                  )}
                  {history.data.producedBatches.map((batch) => (
                    <tr key={batch.id} className="border-b align-top last:border-0">
                      <td className="px-3 py-2">{dateTime(batch.created_at)}</td>
                      <td className="px-3 py-2">{dateTime(batch.manufactured_on)}</td>
                      <td className="px-3 py-2">{batch.batch_no ?? "—"}</td>
                      <td className="px-3 py-2">
                        {batch.operator_name ?? "—"} · {batch.customer?.name ?? "—"}
                      </td>
                      <td className="num px-3 py-2 text-right">
                        {quantityLabel(batch.qty, product.quantity_unit)}
                        {packWeightLabel(batch.qty, product.qty, stockUnit)
                          ? ` · ${packWeightLabel(batch.qty, product.qty, stockUnit)}`
                          : ""}
                      </td>
                      <td className="num px-3 py-2 text-right">
                        {quantityLabel(
                          history.data.productionStockById.get(batch.id)?.available_qty,
                          product.quantity_unit,
                        )}
                        {packWeightLabel(
                          history.data.productionStockById.get(batch.id)?.available_qty,
                          product.qty,
                          stockUnit,
                        )
                          ? ` · ${packWeightLabel(history.data.productionStockById.get(batch.id)?.available_qty, product.qty, stockUnit)}`
                          : ""}
                      </td>
                      <td className="px-3 py-2">
                        <details>
                          <summary className="cursor-pointer text-primary">Full batch</summary>
                          <div className="min-w-64 space-y-2 pt-2 text-xs">
                            <p>
                              Batch {batch.batch_no ?? "—"} · Manufactured{" "}
                              {dateTime(batch.manufactured_on)}
                            </p>
                            <p>
                              Produced: {quantityLabel(batch.qty, product.quantity_unit)}
                              {packWeightLabel(batch.qty, product.qty, stockUnit)
                                ? ` · ${packWeightLabel(batch.qty, product.qty, stockUnit)}`
                                : ""}
                            </p>
                            <p>
                              Sold:{" "}
                              {quantityLabel(
                                history.data.productionStockById.get(batch.id)?.sold_qty,
                                product.quantity_unit,
                              )}
                            </p>
                            <p>
                              Returned:{" "}
                              {quantityLabel(
                                history.data.productionStockById.get(batch.id)?.returned_qty,
                                product.quantity_unit,
                              )}
                            </p>
                            <div>
                              <p className="font-semibold">Materials used</p>
                              {(batch.production_materials ?? []).map((material) => (
                                <p key={material.id}>
                                  {material.product?.name ?? "Material"}:{" "}
                                  {quantityLabel(
                                    material.used_qty,
                                    material.product?.quantity_unit,
                                  )}
                                  {packWeightLabel(
                                    material.used_qty,
                                    material.product?.qty,
                                    material.product?.unit,
                                  )
                                    ? ` · ${packWeightLabel(material.used_qty, material.product?.qty, material.product?.unit)}`
                                    : ""}
                                  {material.purchase?.batch_no
                                    ? ` · lot ${material.purchase.batch_no}`
                                    : ""}
                                </p>
                              ))}
                            </div>
                            <div>
                              <p className="font-semibold">Sub-products</p>
                              {(batch.production_subproducts ?? []).map((subProduct) => (
                                <p key={subProduct.id}>
                                  {subProduct.name} ({subProduct.stock_product?.name ?? "stock"}):{" "}
                                  {qty(subProduct.qty)} {subProduct.unit ?? ""}
                                  {subProduct.weight
                                    ? ` · ${qty(subProduct.weight)} ${subProduct.weight_unit ?? "kg"} each`
                                    : ""}
                                </p>
                              ))}
                            </div>
                          </div>
                        </details>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="space-y-2">
            <h4 className="text-sm font-semibold">Stock added</h4>
            <div className="overflow-x-auto rounded-md border">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/60 text-left text-xs uppercase text-muted-foreground">
                    <th className="px-3 py-2 font-medium">Recorded at</th>
                    <th className="px-3 py-2 font-medium">Purchase date</th>
                    <th className="px-3 py-2 font-medium">Supplier / lot</th>
                    <th className="px-3 py-2 text-right font-medium">Added</th>
                    <th className="px-3 py-2 text-right font-medium">Returned</th>
                    <th className="px-3 py-2 text-right font-medium">Used</th>
                    <th className="px-3 py-2 text-right font-medium">Lot balance</th>
                  </tr>
                </thead>
                <tbody>
                  {Number(product.opening_qty ?? 0) > 0 && (
                    <tr className="border-b last:border-0">
                      <td className="px-3 py-2">{dateTime(product.created_at)}</td>
                      <td className="px-3 py-2">Opening stock</td>
                      <td className="px-3 py-2">Initial entry</td>
                      <td className="num px-3 py-2 text-right">
                        {qty(product.opening_qty)} {stockUnit}
                      </td>
                      <td className="num px-3 py-2 text-right">—</td>
                      <td className="num px-3 py-2 text-right">—</td>
                      <td className="num px-3 py-2 text-right">—</td>
                    </tr>
                  )}
                  {!history.data.purchases.length && Number(product.opening_qty ?? 0) <= 0 && (
                    <tr>
                      <td colSpan={7} className="px-3 py-5 text-center text-muted-foreground">
                        No purchase receipts recorded.
                      </td>
                    </tr>
                  )}
                  {history.data.purchases.map((purchase) => {
                    const lot = history.data.lotsById.get(purchase.id);
                    return (
                      <tr key={purchase.id} className="border-b last:border-0">
                        <td className="px-3 py-2">{dateTime(purchase.created_at)}</td>
                        <td className="px-3 py-2">{purchase.purchase_date ?? "—"}</td>
                        <td className="px-3 py-2">
                          {purchase.supplier?.name ?? "—"} · {purchase.batch_no ?? "No lot"}
                        </td>
                        <td className="num px-3 py-2 text-right">
                          {quantityLabel(purchase.qty, product.quantity_unit)}
                          {packWeightLabel(purchase.qty, product.qty, stockUnit)
                            ? ` · ${packWeightLabel(purchase.qty, product.qty, stockUnit)}`
                            : ""}
                        </td>
                        <td className="num px-3 py-2 text-right">
                          {quantityLabel(lot?.returned_qty, product.quantity_unit)}
                          {packWeightLabel(lot?.returned_qty, product.qty, stockUnit)
                            ? ` · ${packWeightLabel(lot?.returned_qty, product.qty, stockUnit)}`
                            : ""}
                        </td>
                        <td className="num px-3 py-2 text-right">
                          {quantityLabel(lot?.used_qty, product.quantity_unit)}
                          {packWeightLabel(lot?.used_qty, product.qty, stockUnit)
                            ? ` · ${packWeightLabel(lot?.used_qty, product.qty, stockUnit)}`
                            : ""}
                        </td>
                        <td className="num px-3 py-2 text-right">
                          {quantityLabel(lot?.available_qty, product.quantity_unit)}
                          {packWeightLabel(lot?.available_qty, product.qty, stockUnit)
                            ? ` · ${packWeightLabel(lot?.available_qty, product.qty, stockUnit)}`
                            : ""}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <section className="space-y-2">
            <h4 className="text-sm font-semibold">Used in production</h4>
            <div className="overflow-x-auto rounded-md border">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/60 text-left text-xs uppercase text-muted-foreground">
                    <th className="px-3 py-2 font-medium">Recorded at</th>
                    <th className="px-3 py-2 font-medium">Production date</th>
                    <th className="px-3 py-2 font-medium">Product / batch</th>
                    <th className="px-3 py-2 font-medium">Operator / customer</th>
                    <th className="px-3 py-2 text-right font-medium">Material used</th>
                    <th className="px-3 py-2 text-right font-medium">Batch output</th>
                    <th className="px-3 py-2 text-right font-medium">Batch balance</th>
                    <th className="px-3 py-2 font-medium">Batch details</th>
                  </tr>
                </thead>
                <tbody>
                  {!history.data.productionUsage.length && (
                    <tr>
                      <td colSpan={8} className="px-3 py-5 text-center text-muted-foreground">
                        No production usage recorded.
                      </td>
                    </tr>
                  )}
                  {history.data.productionUsage.map((usage) => {
                    const production = usage.production;
                    return (
                      <tr key={usage.id} className="border-b align-top last:border-0">
                        <td className="px-3 py-2">{dateTime(usage.created_at)}</td>
                        <td className="px-3 py-2">{dateTime(production?.manufactured_on)}</td>
                        <td className="px-3 py-2">
                          {production?.product?.name ?? "—"} · {production?.batch_no ?? "—"}
                        </td>
                        <td className="px-3 py-2">
                          {production?.operator_name ?? "—"} · {production?.customer?.name ?? "—"}
                        </td>
                        <td className="num px-3 py-2 text-right">
                          {quantityLabel(usage.used_qty, product.quantity_unit)}
                          {packWeightLabel(usage.used_qty, product.qty, stockUnit)
                            ? ` · ${packWeightLabel(usage.used_qty, product.qty, stockUnit)}`
                            : ""}
                          <div className="text-xs text-muted-foreground">
                            Lot {usage.purchase?.batch_no ?? "—"}
                          </div>
                        </td>
                        <td className="num px-3 py-2 text-right">
                          {quantityLabel(production?.qty, production?.product?.quantity_unit)}
                        </td>
                        <td className="num px-3 py-2 text-right">
                          {quantityLabel(
                            history.data.productionStockById.get(Number(usage.production_id))
                              ?.available_qty,
                            production?.product?.quantity_unit,
                          )}
                        </td>
                        <td className="px-3 py-2">
                          {production && (
                            <details>
                              <summary className="cursor-pointer text-primary">Full batch</summary>
                              <div className="min-w-64 space-y-2 pt-2 text-xs">
                                <p>
                                  Batch {production.batch_no ?? "—"} · Manufactured{" "}
                                  {dateTime(production.manufactured_on)}
                                </p>
                                <p>
                                  Output:{" "}
                                  {quantityLabel(production.qty, production.product?.quantity_unit)}
                                </p>
                                <p>
                                  Balance:{" "}
                                  {quantityLabel(
                                    history.data.productionStockById.get(
                                      Number(usage.production_id),
                                    )?.available_qty,
                                    production.product?.quantity_unit,
                                  )}
                                </p>
                                <div>
                                  <p className="font-semibold">All materials</p>
                                  {(production.production_materials ?? []).map((material) => (
                                    <p key={material.id}>
                                      {material.product?.name ?? "Material"}:{" "}
                                      {quantityLabel(
                                        material.used_qty,
                                        material.product?.quantity_unit,
                                      )}
                                      {packWeightLabel(
                                        material.used_qty,
                                        material.product?.qty,
                                        material.product?.unit,
                                      )
                                        ? ` · ${packWeightLabel(material.used_qty, material.product?.qty, material.product?.unit)}`
                                        : ""}
                                      {material.purchase?.batch_no
                                        ? ` · lot ${material.purchase.batch_no}`
                                        : ""}
                                    </p>
                                  ))}
                                </div>
                                <div>
                                  <p className="font-semibold">Sub-products</p>
                                  {(production.production_subproducts ?? []).map((subProduct) => (
                                    <p key={subProduct.id}>
                                      {subProduct.name}: {qty(subProduct.qty)}{" "}
                                      {subProduct.unit ?? ""}
                                      {subProduct.weight
                                        ? ` · ${qty(subProduct.weight)} ${subProduct.weight_unit ?? "kg"} each`
                                        : ""}
                                    </p>
                                  ))}
                                </div>
                              </div>
                            </details>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <section className="space-y-2">
            <h4 className="text-sm font-semibold">Stock movement log</h4>
            <div className="overflow-x-auto rounded-md border">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/60 text-left text-xs uppercase text-muted-foreground">
                    <th className="px-3 py-2 font-medium">Date and time</th>
                    <th className="px-3 py-2 font-medium">Movement</th>
                    <th className="px-3 py-2 text-right font-medium">Change</th>
                    <th className="px-3 py-2 font-medium">Reference</th>
                  </tr>
                </thead>
                <tbody>
                  {!history.data.movements.length && (
                    <tr>
                      <td colSpan={4} className="px-3 py-5 text-center text-muted-foreground">
                        No stock movements recorded.
                      </td>
                    </tr>
                  )}
                  {history.data.movements.map((movement) => {
                    const change = Number(movement.qty_change);
                    return (
                      <tr key={movement.id} className="border-b last:border-0">
                        <td className="px-3 py-2">{dateTime(movement.created_at)}</td>
                        <td className="px-3 py-2 capitalize">{movementLabel(movement.kind)}</td>
                        <td
                          className={`num px-3 py-2 text-right ${change >= 0 ? "text-success" : "text-destructive"}`}
                        >
                          {change > 0 ? "+" : ""}
                          {quantityLabel(change, product.quantity_unit)}
                          {packWeightLabel(Math.abs(change), product.qty, stockUnit)
                            ? ` · ${packWeightLabel(Math.abs(change), product.qty, stockUnit)}`
                            : ""}
                        </td>
                        <td className="px-3 py-2">
                          {movement.note ?? ""}
                          {movement.production?.batch_no
                            ? ` · Batch ${movement.production.batch_no}`
                            : ""}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
