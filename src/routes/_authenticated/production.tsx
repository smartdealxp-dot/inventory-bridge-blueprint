import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Pencil, Plus, RefreshCw, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { PageHeader, Panel } from "@/components/app-shell";
import { FieldInput, type Field, type Values } from "@/components/crud-page";
import {
  ProductionDetailsDialog,
  type ProductionDetail,
  type ProductionSubProductDetail,
} from "@/components/production-details";
import { ScanBox } from "@/components/scan-box";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useMe } from "@/hooks/use-me";
import { supabase } from "@/integrations/supabase/client";
import { must, rowsOf, rpc, toOptions } from "@/lib/db";
import { pageHead } from "@/lib/meta";
import { downloadCsv, packWeightLabel, qty, quantityLabel } from "@/lib/stock";
import { assertTallyTransactionCanBeDeleted, syncTallyRecord } from "@/lib/tally-sync";
import {
  addScannedSubProduct,
  materialError,
  quantityError,
  subProductError,
  totalSubProductWeight,
  type SubProductLine,
} from "@/lib/transaction-rules";

export const Route = createFileRoute("/_authenticated/production")({
  head: () => pageHead("Production", "Turn raw material lots into finished goods batches."),
  component: ProductionPage,
});

type Material = { purchase_id: string; used_qty: string };

async function loadProductions() {
  const [rows, stock] = await Promise.all([
    rowsOf(
      "productions",
      "*, product:products(name,qty,unit,quantity_unit), customer:customers(name), production_materials(id, purchase_id, used_qty, purchase:purchases(batch_no, unit), product:products(name,qty,unit,quantity_unit)), production_subproducts(id, product_id, name, barcode, qty, unit, weight, weight_unit, created_at, stock_product:products(name))",
      (q) => q.order("id", { ascending: false }),
    ),
    rowsOf("production_stock", "production_id, available_qty, sold_qty"),
  ]);
  const by = new Map(stock.map((s) => [s.production_id, s]));
  return rows.map((r) => ({ ...r, stock: by.get(r.id) }));
}

type ProductionRow = Awaited<ReturnType<typeof loadProductions>>[number];

async function loadLookups() {
  const [products, customers, lots, raw, stockProducts, stock] = await Promise.all([
    rowsOf("products", "id,name,unit,quantity_unit,barcode", (q) =>
      q.eq("type", "sales").eq("status", true).order("name"),
    ),
    rowsOf("customers", "id,name", (q) => q.eq("status", true).order("name")),
    rowsOf("purchase_stock", "*", (q) => q.order("purchase_date", { ascending: true })),
    rowsOf("products", "id,name,barcode,qty,unit,quantity_unit", (q) => q.eq("type", "purchase")),
    rowsOf("products", "id,name,barcode,unit,quantity_unit", (q) =>
      q.eq("status", true).order("name"),
    ),
    rowsOf("product_stock", "product_id,current_qty"),
  ]);
  const rawProducts = new Map(raw.map((product) => [product.id, product]));
  const currentStock = new Map(stock.map((item) => [item.product_id, Number(item.current_qty)]));
  return {
    products: toOptions(products, (r) => r.name),
    customers: toOptions(customers, (r) => r.name),
    lots: lots.map((lot) => ({
      value: String(lot.purchase_id),
      label: `${rawProducts.get(lot.product_id)?.name} · lot ${lot.batch_no ?? "—"} (${quantityLabel(lot.available_qty, rawProducts.get(lot.product_id)?.quantity_unit)}${packWeightLabel(lot.available_qty, rawProducts.get(lot.product_id)?.qty, rawProducts.get(lot.product_id)?.unit) ? ` · ${packWeightLabel(lot.available_qty, rawProducts.get(lot.product_id)?.qty, rawProducts.get(lot.product_id)?.unit)}` : ""} left)`,
      productName: rawProducts.get(lot.product_id)?.name ?? "Raw material",
      batch_no: lot.batch_no,
      unit: lot.unit,
      available: Number(lot.available_qty),
      barcode: raw.find((p) => p.id === lot.product_id)?.barcode,
      weight_per_unit: rawProducts.get(lot.product_id)?.qty,
      weight_unit: rawProducts.get(lot.product_id)?.unit,
      quantity_unit: rawProducts.get(lot.product_id)?.quantity_unit ?? "Nos",
    })),
    stockProducts: stockProducts.map((product) => ({
      ...product,
      current_qty: currentStock.get(product.id) ?? 0,
    })),
  };
}

function ProductionPage() {
  const qc = useQueryClient();
  const me = useMe();
  const canManage = !!me.data?.canManage;
  const isAdmin = !!me.data?.isAdmin;
  const list = useQuery({ queryKey: ["productions"], queryFn: loadProductions });
  const lk = useQuery({ queryKey: ["lookups", "production"], queryFn: loadLookups });
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<ProductionRow | null>(null);
  const [detail, setDetail] = useState<ProductionDetail | null>(null);
  const [values, setValues] = useState<Values>({});
  const [materials, setMaterials] = useState<Material[]>([]);
  const [subProducts, setSubProducts] = useState<SubProductLine[]>([]);
  const [search, setSearch] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const previousUsage = new Map<string, number>();
  for (const material of editing?.production_materials ?? []) {
    const purchaseId = String(material.purchase_id);
    previousUsage.set(purchaseId, (previousUsage.get(purchaseId) ?? 0) + Number(material.used_qty));
  }
  const formLots = (lk.data?.lots ?? [])
    .map((lot) => {
      const available = lot.available + (previousUsage.get(lot.value) ?? 0);
      return {
        ...lot,
        available,
        label: `${lot.productName} · lot ${lot.batch_no ?? "—"} (${quantityLabel(available, lot.quantity_unit)}${packWeightLabel(available, lot.weight_per_unit, lot.weight_unit) ? ` · ${packWeightLabel(available, lot.weight_per_unit, lot.weight_unit)}` : ""} available)`,
      };
    })
    .filter((lot) => lot.available > 0);

  const previousSubProductUsage = new Map<string, number>();
  for (const subProduct of editing?.production_subproducts ?? []) {
    const productId = String(subProduct.product_id);
    previousSubProductUsage.set(
      productId,
      (previousSubProductUsage.get(productId) ?? 0) + Number(subProduct.qty),
    );
  }
  const formStockProducts = (lk.data?.stockProducts ?? []).map((product) => ({
    ...product,
    available: Number(product.current_qty) + (previousSubProductUsage.get(String(product.id)) ?? 0),
  }));

  const refresh = () =>
    ["productions", "lookups", "purchases", "dashboard", "stock", "products"].forEach((key) =>
      qc.invalidateQueries({ queryKey: [key] }),
    );

  const save = useMutation({
    mutationFn: async () => {
      const error =
        quantityError(values.qty) ||
        materialError(materials, formLots) ||
        subProductError(
          subProducts,
          formStockProducts.map((product) => ({
            id: String(product.id),
            available: product.available,
          })),
        );
      if (error) throw new Error(error);
      if (!values.product_id || !String(values.batch_no ?? "").trim())
        throw new Error("Choose a finished good and enter a batch number.");
      const payload = {
        ...values,
        subproducts: subProducts.map((subProduct) => ({
          ...subProduct,
          qty: Number(subProduct.qty),
          weight: Number(subProduct.weight || 0),
        })),
      };
      if (editing) {
        await rpc("update_production", { p: { ...payload, id: editing.id }, materials });
        return { id: editing.id, wasUpdate: true };
      }
      return {
        id: await rpc<number>("create_production", { p: payload, materials }),
        wasUpdate: false,
      };
    },
    onSuccess: ({ id, wasUpdate }) => {
      toast.success(
        `Production batch ${wasUpdate ? "updated" : "saved"}; sub-product stock updated`,
      );
      setOpen(false);
      setEditing(null);
      refresh();
      void syncTallyRecord("production", id).catch((error: unknown) => {
        const message = error instanceof Error ? error.message : "Unknown Tally sync error.";
        toast.error(
          `Production batch ${wasUpdate ? "updated" : "saved"}, but Tally sync failed: ${message}`,
        );
      });
    },
    onError: (error: Error) => {
      setFormError(error.message);
      toast.error(error.message);
    },
  });

  const remove = useMutation({
    mutationFn: async (rowId: number) => {
      assertTallyTransactionCanBeDeleted("production", rowId);
      return must(await supabase.from("productions").delete().eq("id", rowId));
    },
    onSuccess: () => {
      toast.success("Batch deleted; sub-product stock restored");
      setDetail(null);
      refresh();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const fields: Field[] = [
    {
      name: "product_id",
      label: "Finished good",
      type: "select",
      required: true,
      options: lk.data?.products ?? [],
      onPick: (option, set) => set({ unit: option?.data?.quantity_unit || "Nos" }),
    },
    { name: "batch_no", label: "Batch no.", type: "text", required: true },
    { name: "qty", label: "Quantity produced", type: "number", required: true },
    { name: "unit", label: "Count unit", type: "text" },
    { name: "manufactured_on", label: "Manufactured on", type: "date" },
    { name: "operator_name", label: "Operator", type: "text" },
    {
      name: "customer_id",
      label: "For customer (optional)",
      type: "select",
      options: lk.data?.customers ?? [],
    },
    { name: "description", label: "Notes", type: "textarea" },
  ];

  const rows = (list.data ?? []).filter((row) =>
    `${row.batch_no ?? ""} ${row.product?.name ?? ""} ${row.operator_name ?? ""} ${(
      row.production_subproducts ?? []
    )
      .map((subProduct: ProductionSubProductDetail) => subProduct.name)
      .join(" ")}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );

  const openNew = () => {
    setEditing(null);
    setFormError(null);
    setValues({ manufactured_on: new Date().toISOString().slice(0, 10) });
    setMaterials([{ purchase_id: "", used_qty: "" }]);
    setSubProducts([]);
    setOpen(true);
  };

  const openEdit = (row: ProductionRow) => {
    setEditing(row);
    setFormError(null);
    setValues({
      product_id: String(row.product_id),
      batch_no: row.batch_no ?? "",
      qty: String(row.qty ?? ""),
      unit: row.unit ?? "",
      manufactured_on: row.manufactured_on?.slice(0, 10) ?? "",
      operator_name: row.operator_name ?? "",
      customer_id: row.customer_id == null ? "" : String(row.customer_id),
      description: row.description ?? "",
    });
    setMaterials(
      (row.production_materials ?? []).map((material: Material) => ({
        purchase_id: String(material.purchase_id),
        used_qty: String(material.used_qty),
      })),
    );
    setSubProducts(
      (row.production_subproducts ?? []).map((subProduct: ProductionSubProductDetail) => ({
        product_id: String(subProduct.product_id ?? ""),
        name: subProduct.name,
        barcode: subProduct.barcode ?? "",
        qty: String(subProduct.qty),
        unit: subProduct.unit ?? "",
        weight: String(subProduct.weight ?? 0),
        weight_unit: subProduct.weight_unit === "g" ? "g" : "kg",
      })),
    );
    setOpen(true);
  };

  const addBlankSubProduct = () =>
    setSubProducts((all) => [
      ...all,
      {
        product_id: "",
        name: "",
        barcode: "",
        qty: "1",
        unit: "",
        weight: "0",
        weight_unit: "kg",
      },
    ]);

  return (
    <>
      <PageHeader
        title="Production"
        description="Each batch draws raw material and linked sub-products from stock, with dated quantity and weight history."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              disabled={!rows.length}
              onClick={() =>
                downloadCsv(
                  "production",
                  rows.map((row) => ({
                    date: row.manufactured_on,
                    batch: row.batch_no,
                    product: row.product?.name,
                    quantity: row.qty,
                    unit: row.unit,
                    available: row.stock?.available_qty,
                    operator: row.operator_name,
                    subproducts: (row.production_subproducts ?? [])
                      .map((subProduct: ProductionSubProductDetail) => {
                        const weightUnit = subProduct.weight_unit ?? "kg";
                        const totalWeight = totalSubProductWeight(
                          subProduct.qty,
                          subProduct.weight,
                        );
                        return `${subProduct.name}: ${subProduct.qty} ${subProduct.unit ?? ""}, ${subProduct.weight} ${weightUnit}/unit, ${totalWeight} ${weightUnit} total`;
                      })
                      .join(" | "),
                  })),
                )
              }
            >
              <Download className="size-4" /> Export
            </Button>
            {canManage && (
              <Button variant="accent" onClick={openNew}>
                <Plus className="size-4" /> New batch
              </Button>
            )}
          </div>
        }
      />
      <Panel>
        <div className="flex items-center gap-3 border-b p-3">
          <Input
            className="max-w-xs"
            placeholder="Search batches or sub-products…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <Button variant="ghost" size="icon" aria-label="Refresh production" onClick={refresh}>
            <RefreshCw className="size-4" />
          </Button>
          <span className="num ml-auto text-xs text-muted-foreground">{rows.length} batches</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-muted/60 text-left text-xs uppercase tracking-wide text-muted-foreground">
                <th className="px-3 py-2 font-medium">Date</th>
                <th className="px-3 py-2 font-medium">Batch</th>
                <th className="px-3 py-2 font-medium">Product</th>
                <th className="px-3 py-2 font-medium">Raw material used</th>
                <th className="px-3 py-2 font-medium">Sub-products / weight</th>
                <th className="px-3 py-2 text-right font-medium">Produced</th>
                <th className="px-3 py-2 text-right font-medium">Available</th>
                <th className="px-3 py-2 font-medium">Operator</th>
                {canManage && <th className="w-24" />}
              </tr>
            </thead>
            <tbody>
              {list.isLoading && (
                <tr>
                  <td colSpan={99} className="px-3 py-8 text-center text-muted-foreground">
                    Loading…
                  </td>
                </tr>
              )}
              {list.error && (
                <tr>
                  <td colSpan={99} className="px-3 py-8 text-center text-destructive">
                    {(list.error as Error).message}
                  </td>
                </tr>
              )}
              {!list.isLoading && !rows.length && (
                <tr>
                  <td colSpan={99} className="px-3 py-10 text-center text-muted-foreground">
                    No production batches yet.
                  </td>
                </tr>
              )}
              {rows.map((row) => (
                <tr key={row.id} className="border-b align-top last:border-0 hover:bg-muted/40">
                  <td className="px-3 py-2">{row.manufactured_on?.slice(0, 10)}</td>
                  <td className="num px-3 py-2">{row.batch_no ?? "—"}</td>
                  <td className="px-3 py-2 font-medium">
                    <Button
                      variant="link"
                      className="h-auto p-0 font-medium"
                      onClick={() => setDetail(row)}
                    >
                      {row.product?.name}
                    </Button>
                  </td>
                  <td className="px-3 py-2 text-xs text-muted-foreground">
                    {(row.production_materials ?? []).map(
                      (material: {
                        id: number;
                        used_qty: number;
                        product?: {
                          name: string;
                          qty?: number;
                          unit?: string;
                          quantity_unit?: string;
                        };
                        purchase?: { batch_no: string; unit: string };
                      }) => (
                        <div key={material.id}>
                          {material.product?.name} · lot {material.purchase?.batch_no ?? "—"} ·{" "}
                          <span className="num">
                            {quantityLabel(material.used_qty, material.product?.quantity_unit)}
                            {packWeightLabel(
                              material.used_qty,
                              material.product?.qty,
                              material.product?.unit,
                            )
                              ? ` · ${packWeightLabel(material.used_qty, material.product?.qty, material.product?.unit)}`
                              : ""}
                          </span>
                        </div>
                      ),
                    )}
                  </td>
                  <td className="px-3 py-2 text-xs text-muted-foreground">
                    {row.production_subproducts?.length
                      ? row.production_subproducts.map((subProduct: ProductionSubProductDetail) => (
                          <div key={subProduct.id}>
                            <span className="font-medium text-foreground">{subProduct.name}</span> ·{" "}
                            <span className="num">
                              {qty(subProduct.qty)} {subProduct.unit ?? ""} ·{" "}
                              {qty(subProduct.weight)} {subProduct.weight_unit ?? "kg"}/unit ·{" "}
                              {qty(totalSubProductWeight(subProduct.qty, subProduct.weight))}{" "}
                              {subProduct.weight_unit ?? "kg"} total
                            </span>
                          </div>
                        ))
                      : "—"}
                  </td>
                  <td className="num px-3 py-2 text-right">
                    {quantityLabel(row.qty, row.product?.quantity_unit)}
                    {packWeightLabel(row.qty, row.product?.qty, row.product?.unit)
                      ? ` · ${packWeightLabel(row.qty, row.product?.qty, row.product?.unit)}`
                      : ""}
                  </td>
                  <td className="num px-3 py-2 text-right">
                    {quantityLabel(row.stock?.available_qty, row.product?.quantity_unit)}
                    {packWeightLabel(row.stock?.available_qty, row.product?.qty, row.product?.unit)
                      ? ` · ${packWeightLabel(row.stock?.available_qty, row.product?.qty, row.product?.unit)}`
                      : ""}
                  </td>
                  <td className="px-3 py-2">{row.operator_name ?? "—"}</td>
                  {canManage && (
                    <td className="px-2 py-1">
                      <div className="flex">
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label="Edit batch"
                          onClick={() => openEdit(row)}
                        >
                          <Pencil className="size-4" />
                        </Button>
                        {isAdmin && (
                          <Button
                            size="icon"
                            variant="ghost"
                            aria-label="Delete batch"
                            onClick={() => {
                              if (Number(row.stock?.sold_qty) > 0) {
                                toast.error("This batch has sales — delete those first.");
                                return;
                              }
                              if (
                                confirm(
                                  `Delete batch ${row.batch_no ?? row.id}? Raw material and sub-product stock will go back.`,
                                )
                              )
                                remove.mutate(row.id);
                            }}
                          >
                            <Trash2 className="size-4 text-destructive" />
                          </Button>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit" : "New"} production batch</DialogTitle>
          </DialogHeader>
          <form
            className="grid gap-4 sm:grid-cols-2"
            onSubmit={(event) => {
              event.preventDefault();
              save.mutate();
            }}
          >
            {fields.map((field) => (
              <FieldInput
                key={field.name}
                field={field}
                values={values}
                set={(patch) => setValues((current: Values) => ({ ...current, ...patch }))}
              />
            ))}
            <div className="space-y-2 sm:col-span-2">
              <ScanBox
                autoFocus={false}
                busy={save.isPending || lk.isLoading}
                placeholder="Scan raw material barcode; repeat scan increases quantity"
                onScan={(code) => {
                  const lot = formLots.find((item) => item.barcode === code);
                  if (!lot) {
                    toast.error("No available raw material lot matches this barcode.");
                    return;
                  }
                  setMaterials((all) => {
                    const existing = all.findIndex(
                      (material) => material.purchase_id === lot.value,
                    );
                    if (existing >= 0)
                      return all.map((material, index) =>
                        index === existing
                          ? { ...material, used_qty: String(Number(material.used_qty || 0) + 1) }
                          : material,
                      );
                    const empty = all.findIndex(
                      (material) => !material.purchase_id && !material.used_qty,
                    );
                    return empty >= 0
                      ? all.map((material, index) =>
                          index === empty ? { purchase_id: lot.value, used_qty: "1" } : material,
                        )
                      : [...all, { purchase_id: lot.value, used_qty: "1" }];
                  });
                  toast.success(lot.label);
                }}
              />
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold">Raw material used</h3>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setMaterials((all) => [...all, { purchase_id: "", used_qty: "" }])}
                >
                  <Plus className="size-3" /> Add lot
                </Button>
              </div>
              {materials.map((material, index) => {
                const lot = formLots.find((item) => item.value === material.purchase_id);
                const over =
                  lot &&
                  materials
                    .filter((item) => item.purchase_id === lot.value)
                    .reduce((total, item) => total + Number(item.used_qty || 0), 0) > lot.available;
                return (
                  <div key={index} className="flex items-start gap-2">
                    <div className="flex-1">
                      <Select
                        value={material.purchase_id}
                        onValueChange={(value) =>
                          setMaterials((all) =>
                            all.map((item, itemIndex) =>
                              itemIndex === index ? { ...item, purchase_id: value } : item,
                            ),
                          )
                        }
                      >
                        <SelectTrigger aria-label="Purchase lot">
                          <SelectValue placeholder="Choose a purchase lot (oldest first)" />
                        </SelectTrigger>
                        <SelectContent>
                          {formLots.map((item) => (
                            <SelectItem key={item.value} value={item.value}>
                              {item.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      {over && (
                        <p className="mt-1 text-xs text-destructive">
                          Only {qty(lot.available)} left in this lot
                        </p>
                      )}
                    </div>
                    <div className="grid gap-1">
                      <Input
                        className="w-28"
                        type="number"
                        min="0"
                        step="any"
                        placeholder="Qty"
                        aria-label="Quantity used"
                        value={material.used_qty}
                        onChange={(event) =>
                          setMaterials((all) =>
                            all.map((item, itemIndex) =>
                              itemIndex === index
                                ? { ...item, used_qty: event.target.value }
                                : item,
                            ),
                          )
                        }
                      />
                      {lot &&
                        packWeightLabel(
                          material.used_qty,
                          lot.weight_per_unit,
                          lot.weight_unit,
                        ) && (
                          <span className="text-xs text-muted-foreground">
                            {packWeightLabel(
                              material.used_qty,
                              lot.weight_per_unit,
                              lot.weight_unit,
                            )}
                          </span>
                        )}
                    </div>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label="Remove lot"
                      onClick={() =>
                        setMaterials((all) => all.filter((_, itemIndex) => itemIndex !== index))
                      }
                    >
                      <X className="size-4" />
                    </Button>
                  </div>
                );
              })}
            </div>

            <section className="space-y-3 rounded-md border p-3 sm:col-span-2">
              <div>
                <h3 className="text-sm font-semibold">Sub-products</h3>
                <p className="text-xs text-muted-foreground">
                  Link an existing stock product, then enter its batch-specific name and weight per
                  unit. Total weight updates automatically when quantity changes or you scan again.
                  Saving reduces linked stock.
                </p>
              </div>
              <ScanBox
                autoFocus={false}
                globalScanner={false}
                busy={save.isPending || lk.isLoading}
                placeholder="Focus here and scan sub-product; repeat scan increases quantity"
                onScan={(code) => {
                  const product = formStockProducts.find((item) => item.barcode === code);
                  if (!product) {
                    toast.error(
                      "No stock product matches this barcode. Add its barcode in Products first.",
                    );
                    return;
                  }
                  setSubProducts((all) => addScannedSubProduct(all, product));
                  toast.success(`${product.name}: sub-product quantity increased`);
                }}
              />
              <div className="flex items-center justify-between">
                <p className="text-xs text-muted-foreground">
                  USB/Bluetooth, camera or manual entry
                </p>
                <Button type="button" size="sm" variant="outline" onClick={addBlankSubProduct}>
                  <Plus className="size-3" /> Add sub-product
                </Button>
              </div>
              {!subProducts.length && (
                <p className="rounded-md border border-dashed p-3 text-center text-xs text-muted-foreground">
                  No sub-products added. Scan a barcode or use Add sub-product.
                </p>
              )}
              {subProducts.map((subProduct, index) => (
                <div
                  key={index}
                  className="grid items-end gap-2 rounded-md border bg-muted/20 p-3 sm:grid-cols-2 lg:grid-cols-4"
                >
                  <label className="grid gap-1 text-xs font-medium sm:col-span-2">
                    Linked stock product
                    <Select
                      value={subProduct.product_id}
                      onValueChange={(value) => {
                        const product = formStockProducts.find((item) => String(item.id) === value);
                        setSubProducts((all) =>
                          all.map((item, itemIndex) =>
                            itemIndex === index
                              ? {
                                  ...item,
                                  product_id: value,
                                  name: item.name.trim() || product?.name || "",
                                  barcode: product?.barcode ?? "",
                                  unit: product?.quantity_unit ?? "Nos",
                                }
                              : item,
                          ),
                        );
                      }}
                    >
                      <SelectTrigger aria-label={`Sub-product stock product ${index + 1}`}>
                        <SelectValue placeholder="Choose stock product" />
                      </SelectTrigger>
                      <SelectContent>
                        {formStockProducts.map((product) => (
                          <SelectItem key={product.id} value={String(product.id)}>
                            {product.name} ·{" "}
                            {quantityLabel(product.available, product.quantity_unit)} available
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </label>
                  <label className="grid gap-1 text-xs font-medium sm:col-span-2">
                    Custom sub-product name
                    <Input
                      aria-label={`Sub-product name ${index + 1}`}
                      placeholder="Type plastic part, cap, label…"
                      value={subProduct.name}
                      onChange={(event) =>
                        setSubProducts((all) =>
                          all.map((item, itemIndex) =>
                            itemIndex === index ? { ...item, name: event.target.value } : item,
                          ),
                        )
                      }
                    />
                  </label>
                  <label className="grid gap-1 text-xs font-medium">
                    Quantity
                    <Input
                      aria-label={`Sub-product quantity ${index + 1}`}
                      type="number"
                      min="0"
                      step="any"
                      value={subProduct.qty}
                      onChange={(event) =>
                        setSubProducts((all) =>
                          all.map((item, itemIndex) =>
                            itemIndex === index ? { ...item, qty: event.target.value } : item,
                          ),
                        )
                      }
                    />
                  </label>
                  <label className="grid gap-1 text-xs font-medium">
                    Quantity unit
                    <Input
                      aria-label={`Sub-product unit ${index + 1}`}
                      placeholder="pcs / kg"
                      value={subProduct.unit}
                      onChange={(event) =>
                        setSubProducts((all) =>
                          all.map((item, itemIndex) =>
                            itemIndex === index ? { ...item, unit: event.target.value } : item,
                          ),
                        )
                      }
                    />
                  </label>
                  <label className="grid gap-1 text-xs font-medium">
                    Weight per unit
                    <Input
                      aria-label={`Sub-product weight ${index + 1}`}
                      type="number"
                      min="0"
                      step="any"
                      value={subProduct.weight}
                      onChange={(event) =>
                        setSubProducts((all) =>
                          all.map((item, itemIndex) =>
                            itemIndex === index ? { ...item, weight: event.target.value } : item,
                          ),
                        )
                      }
                    />
                    <span className="text-xs font-normal text-muted-foreground">
                      Total:{" "}
                      <span className="num font-medium text-foreground">
                        {qty(totalSubProductWeight(subProduct.qty, subProduct.weight))}{" "}
                        {subProduct.weight_unit}
                      </span>
                    </span>
                  </label>
                  <label className="grid gap-1 text-xs font-medium">
                    Weight unit
                    <Select
                      value={subProduct.weight_unit}
                      onValueChange={(value: "g" | "kg") =>
                        setSubProducts((all) =>
                          all.map((item, itemIndex) =>
                            itemIndex === index ? { ...item, weight_unit: value } : item,
                          ),
                        )
                      }
                    >
                      <SelectTrigger aria-label={`Sub-product weight unit ${index + 1}`}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="kg">kg</SelectItem>
                        <SelectItem value="g">g</SelectItem>
                      </SelectContent>
                    </Select>
                  </label>
                  <div className="sm:col-span-2 lg:col-span-4">
                    <div className="flex items-center justify-between gap-2">
                      <p className="num text-xs text-muted-foreground">
                        {subProduct.barcode || "No barcode"}
                      </p>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          setSubProducts((all) => all.filter((_, itemIndex) => itemIndex !== index))
                        }
                      >
                        <X className="size-3" /> Remove
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </section>
            {formError && (
              <p role="alert" className="text-sm text-destructive sm:col-span-2">
                {formError}
              </p>
            )}
            <DialogFooter className="sm:col-span-2">
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={save.isPending || lk.isLoading || !!lk.error}>
                {save.isPending ? "Saving…" : editing ? "Update batch" : "Save batch"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <ProductionDetailsDialog production={detail} onClose={() => setDetail(null)} />
    </>
  );
}
