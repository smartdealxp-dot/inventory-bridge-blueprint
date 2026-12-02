import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Pencil, Plus, RefreshCw, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { PageHeader, Panel } from "@/components/app-shell";
import { FieldInput, type Field, type Values } from "@/components/crud-page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useMe } from "@/hooks/use-me";
import { must, rowsOf, rpc, toOptions } from "@/lib/db";
import { supabase } from "@/integrations/supabase/client";
import { pageHead } from "@/lib/meta";
import { downloadCsv, qty } from "@/lib/stock";
import { ScanBox } from "@/components/scan-box";
import { materialError, quantityError } from "@/lib/transaction-rules";
import { assertTallyTransactionCanBeDeleted, syncTallyRecord } from "@/lib/tally-sync";

export const Route = createFileRoute("/_authenticated/production")({
  head: () => pageHead("Production", "Turn raw material lots into finished goods batches."),
  component: ProductionPage,
});

type Material = { purchase_id: string; used_qty: string };

async function loadProductions() {
  const [rows, stock] = await Promise.all([
    rowsOf(
      "productions",
      "*, product:products(name), customer:customers(name), production_materials(id, purchase_id, used_qty, purchase:purchases(batch_no, unit), product:products(name))",
      (q) => q.order("id", { ascending: false }),
    ),
    rowsOf("production_stock", "production_id, available_qty, sold_qty"),
  ]);
  const by = new Map(stock.map((s) => [s.production_id, s]));
  return rows.map((r) => ({ ...r, stock: by.get(r.id) }));
}

type ProductionRow = Awaited<ReturnType<typeof loadProductions>>[number];

async function loadLookups() {
  const [products, customers, lots, raw] = await Promise.all([
    rowsOf("products", "id,name,unit,barcode", (q) =>
      q.eq("type", "sales").eq("status", true).order("name"),
    ),
    rowsOf("customers", "id,name", (q) => q.eq("status", true).order("name")),
    rowsOf("purchase_stock", "*", (q) => q.order("purchase_date", { ascending: true })),
    rowsOf("products", "id,name,barcode", (q) => q.eq("type", "purchase")),
  ]);
  const rn = new Map(raw.map((p) => [p.id, p.name]));
  return {
    products: toOptions(products, (r) => r.name),
    customers: toOptions(customers, (r) => r.name),
    lots: lots.map((l) => ({
      value: String(l.purchase_id),
      label: `${rn.get(l.product_id)} · lot ${l.batch_no ?? "—"} (${qty(l.available_qty)} ${l.unit ?? ""} left)`,
      productName: rn.get(l.product_id) ?? "Raw material",
      batch_no: l.batch_no,
      unit: l.unit,
      available: Number(l.available_qty),
      barcode: raw.find((p) => p.id === l.product_id)?.barcode,
    })),
  };
}

function ProductionPage() {
  const qc = useQueryClient();
  const me = useMe();
  const isAdmin = !!me.data?.isAdmin;
  const list = useQuery({ queryKey: ["productions"], queryFn: loadProductions });
  const lk = useQuery({ queryKey: ["lookups", "production"], queryFn: loadLookups });
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<ProductionRow | null>(null);
  const [values, setValues] = useState<Values>({});
  const [materials, setMaterials] = useState<Material[]>([]);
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
        label: `${lot.productName} · lot ${lot.batch_no ?? "—"} (${qty(available)} ${lot.unit ?? ""} available)`,
      };
    })
    .filter((lot) => lot.available > 0);

  const refresh = () =>
    ["productions", "lookups", "purchases", "dashboard", "stock"].forEach((k) =>
      qc.invalidateQueries({ queryKey: [k] }),
    );

  const save = useMutation({
    mutationFn: async () => {
      const error = quantityError(values.qty) || materialError(materials, formLots);
      if (error) throw new Error(error);
      if (!values.product_id || !String(values.batch_no ?? "").trim())
        throw new Error("Choose a finished good and enter a batch number.");
      if (editing) {
        await rpc("update_production", {
          p: { ...values, id: editing.id },
          materials,
        });
        return { id: editing.id, wasUpdate: true };
      }
      return {
        id: await rpc<number>("create_production", { p: values, materials }),
        wasUpdate: false,
      };
    },
    onSuccess: ({ id, wasUpdate }) => {
      toast.success(`Production batch ${wasUpdate ? "updated" : "saved"}`);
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
    onError: (e: Error) => {
      setFormError(e.message);
      toast.error(e.message);
    },
  });

  const remove = useMutation({
    mutationFn: async (rowId: number) => {
      assertTallyTransactionCanBeDeleted("production", rowId);
      return must(await supabase.from("productions").delete().eq("id", rowId));
    },
    onSuccess: () => {
      toast.success("Batch deleted");
      refresh();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const fields: Field[] = [
    {
      name: "product_id",
      label: "Finished good",
      type: "select",
      required: true,
      options: lk.data?.products ?? [],
      onPick: (o, set) => set({ unit: o?.data?.unit || "" }),
    },
    { name: "batch_no", label: "Batch no.", type: "text", required: true },
    { name: "qty", label: "Quantity produced", type: "number", required: true },
    { name: "unit", label: "Unit", type: "text" },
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

  const rows = (list.data ?? []).filter((r) =>
    `${r.batch_no ?? ""} ${r.product?.name ?? ""} ${r.operator_name ?? ""}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );

  const openNew = () => {
    setEditing(null);
    setFormError(null);
    setValues({ manufactured_on: new Date().toISOString().slice(0, 10) });
    setMaterials([{ purchase_id: "", used_qty: "" }]);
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
    setOpen(true);
  };

  return (
    <>
      <PageHeader
        title="Production"
        description="Each batch draws raw material from purchase lots and adds finished goods to stock."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              disabled={!rows.length}
              onClick={() =>
                downloadCsv(
                  "production",
                  rows.map((r) => ({
                    date: r.manufactured_on,
                    batch: r.batch_no,
                    product: r.product?.name,
                    quantity: r.qty,
                    unit: r.unit,
                    available: r.stock?.available_qty,
                    operator: r.operator_name,
                  })),
                )
              }
            >
              <Download className="size-4" /> Export
            </Button>
            {isAdmin && (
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
            placeholder="Search batches…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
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
                <th className="px-3 py-2 text-right font-medium">Produced</th>
                <th className="px-3 py-2 text-right font-medium">Available</th>
                <th className="px-3 py-2 font-medium">Operator</th>
                {isAdmin && <th className="w-24" />}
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
              {rows.map((r) => (
                <tr key={r.id} className="border-b align-top last:border-0 hover:bg-muted/40">
                  <td className="px-3 py-2">{r.manufactured_on?.slice(0, 10)}</td>
                  <td className="num px-3 py-2">{r.batch_no ?? "—"}</td>
                  <td className="px-3 py-2 font-medium">{r.product?.name}</td>
                  <td className="px-3 py-2 text-xs text-muted-foreground">
                    {(r.production_materials ?? []).map(
                      (m: {
                        id: number;
                        used_qty: number;
                        product?: { name: string };
                        purchase?: { batch_no: string; unit: string };
                      }) => (
                        <div key={m.id}>
                          {m.product?.name} · lot {m.purchase?.batch_no ?? "—"} ·{" "}
                          <span className="num">
                            {qty(m.used_qty)} {m.purchase?.unit ?? ""}
                          </span>
                        </div>
                      ),
                    )}
                  </td>
                  <td className="num px-3 py-2 text-right">
                    {qty(r.qty)} {r.unit ?? ""}
                  </td>
                  <td className="num px-3 py-2 text-right">{qty(r.stock?.available_qty)}</td>
                  <td className="px-3 py-2">{r.operator_name ?? "—"}</td>
                  {isAdmin && (
                    <td className="px-2 py-1">
                      <div className="flex">
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label="Edit batch"
                          onClick={() => openEdit(r)}
                        >
                          <Pencil className="size-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label="Delete batch"
                          onClick={() => {
                            if (Number(r.stock?.sold_qty) > 0) {
                              toast.error("This batch has sales — delete those first.");
                              return;
                            }
                            if (
                              confirm(
                                `Delete batch ${r.batch_no ?? r.id}? Raw material goes back to its lots.`,
                              )
                            )
                              remove.mutate(r.id);
                          }}
                        >
                          <Trash2 className="size-4 text-destructive" />
                        </Button>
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
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit" : "New"} production batch</DialogTitle>
          </DialogHeader>
          <form
            className="grid gap-4 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              save.mutate();
            }}
          >
            {fields.map((f) => (
              <FieldInput
                key={f.name}
                field={f}
                values={values}
                set={(p) => setValues((v: Values) => ({ ...v, ...p }))}
              />
            ))}
            <div className="space-y-2 sm:col-span-2">
              <ScanBox
                autoFocus={false}
                busy={save.isPending || lk.isLoading}
                onScan={(code) => {
                  const lot = formLots.find((l) => l.barcode === code);
                  if (!lot) {
                    toast.error("No available raw material lot matches this barcode.");
                    return;
                  }
                  setMaterials((all) => {
                    const existing = all.findIndex((m) => m.purchase_id === lot.value);
                    if (existing >= 0)
                      return all.map((m, i) =>
                        i === existing
                          ? { ...m, used_qty: String(Number(m.used_qty || 0) + 1) }
                          : m,
                      );
                    const empty = all.findIndex((m) => !m.purchase_id && !m.used_qty);
                    return empty >= 0
                      ? all.map((m, i) =>
                          i === empty ? { purchase_id: lot.value, used_qty: "1" } : m,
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
                  onClick={() => setMaterials((m) => [...m, { purchase_id: "", used_qty: "" }])}
                >
                  <Plus className="size-3" /> Add lot
                </Button>
              </div>
              {materials.map((m, i) => {
                const lot = formLots.find((l) => l.value === m.purchase_id);
                const over =
                  lot &&
                  materials
                    .filter((m) => m.purchase_id === lot.value)
                    .reduce((n, m) => n + Number(m.used_qty || 0), 0) > lot.available;
                return (
                  <div key={i} className="flex items-start gap-2">
                    <div className="flex-1">
                      <Select
                        value={m.purchase_id}
                        onValueChange={(val) =>
                          setMaterials((all) =>
                            all.map((x, j) => (j === i ? { ...x, purchase_id: val } : x)),
                          )
                        }
                      >
                        <SelectTrigger aria-label="Purchase lot">
                          <SelectValue placeholder="Choose a purchase lot (oldest first)" />
                        </SelectTrigger>
                        <SelectContent>
                          {formLots.map((l) => (
                            <SelectItem key={l.value} value={l.value}>
                              {l.label}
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
                    <Input
                      className="w-28"
                      type="number"
                      min="0"
                      step="any"
                      placeholder="Qty"
                      aria-label="Quantity used"
                      value={m.used_qty}
                      onChange={(e) =>
                        setMaterials((all) =>
                          all.map((x, j) => (j === i ? { ...x, used_qty: e.target.value } : x)),
                        )
                      }
                    />
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label="Remove lot"
                      onClick={() => setMaterials((all) => all.filter((_, j) => j !== i))}
                    >
                      <X className="size-4" />
                    </Button>
                  </div>
                );
              })}
            </div>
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
    </>
  );
}
