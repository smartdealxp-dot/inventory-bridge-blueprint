/* eslint-disable @typescript-eslint/no-explicit-any */
import { Fragment, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ChevronRight, Pencil, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader, Panel } from "@/components/app-shell";
import { FieldInput, useTable, type Values } from "@/components/crud-page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useMe } from "@/hooks/use-me";
import { loadPurchaseLots, nameOf } from "@/lib/lookups";
import { qty } from "@/lib/stock";
import { pageHead } from "@/lib/meta";

export const Route = createFileRoute("/_authenticated/production")({
  head: () => pageHead("Production", "Turn raw material lots into finished production batches."),
  component: ProductionPage,
});

type Mat = { purchase_id: string; used_qty: string; loss_qty: string; return_qty: string; prev?: number };

function ProductionPage() {
  const qc = useQueryClient();
  const me = useMe();
  const isAdmin = !!me.data?.isAdmin;
  const list = useTable(
    "productions",
    "*, product:products(name), customer:customers(name), materials:production_materials(*, product:products(name), supplier:suppliers(name), purchase:purchases(batch_no))",
  );
  const lk = useQuery({ queryKey: ["lookups", "lots"], queryFn: loadPurchaseLots });
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [values, setValues] = useState<Values>({});
  const [mats, setMats] = useState<Mat[]>([]);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [search, setSearch] = useState("");

  const products = (lk.data?.products ?? []).filter((p: any) => p.type === "sales");
  const lots = (lk.data?.lots ?? []) as any[];

  const refresh = () =>
    ["productions", "lookups", "purchases", "sales"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));

  const openNew = () => {
    setEditing(null);
    setValues({ manufactured_on: new Date().toISOString().slice(0, 10), status: true });
    setMats([{ purchase_id: "", used_qty: "", loss_qty: "", return_qty: "" }]);
    setOpen(true);
  };
  const openEdit = (r: any) => {
    setEditing(r);
    setValues({
      ...r,
      product_id: String(r.product_id),
      customer_id: r.customer_id ? String(r.customer_id) : "",
      manufactured_on: r.manufactured_on?.slice(0, 10) ?? "",
    });
    setMats(
      (r.materials ?? []).map((m: any) => ({
        purchase_id: String(m.purchase_id),
        used_qty: String(m.used_qty),
        loss_qty: String(m.loss_qty ?? ""),
        return_qty: String(m.return_qty ?? ""),
        prev: Number(m.used_qty),
      })),
    );
    setOpen(true);
  };

  const save = useMutation({
    mutationFn: async () => {
      const db = supabase as any;
      const row = {
        product_id: Number(values.product_id),
        customer_id: values.customer_id ? Number(values.customer_id) : null,
        batch_no: values.batch_no || null,
        qty: Number(values.qty),
        unit: values.unit || null,
        operator_name: values.operator_name || null,
        description: values.description || null,
        manufactured_on: values.manufactured_on || null,
        status: !!values.status,
      };
      let pid = editing?.id;
      if (editing) {
        const { error } = await db.from("productions").update(row).eq("id", pid);
        if (error) throw error;
        const { error: e2 } = await db.from("production_materials").delete().eq("production_id", pid);
        if (e2) throw e2;
      } else {
        const { data, error } = await db.from("productions").insert(row).select("id").single();
        if (error) throw error;
        pid = data.id;
      }
      const matRows = mats
        .filter((m) => m.purchase_id && Number(m.used_qty) > 0)
        .map((m) => {
          const lot = lots.find((l) => String(l.purchase_id) === m.purchase_id);
          return {
            production_id: pid,
            purchase_id: Number(m.purchase_id),
            product_id: lot.product_id,
            supplier_id: lot.supplier_id,
            used_qty: Number(m.used_qty),
            used_price: Number(lot.price ?? 0),
            loss_qty: Number(m.loss_qty || 0),
            return_qty: Number(m.return_qty || 0),
          };
        });
      if (matRows.length) {
        const { error } = await db.from("production_materials").insert(matRows);
        if (error) {
          if (!editing) await db.from("productions").delete().eq("id", pid);
          throw error;
        }
      }
    },
    onSuccess: () => {
      toast.success(editing ? "Batch updated" : "Batch recorded");
      setOpen(false);
      refresh();
    },
    onError: (e: any) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: async (id: number) => {
      const { error } = await (supabase as any).from("productions").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Batch deleted");
      refresh();
    },
    onError: (e: any) => toast.error(e.message),
  });

  const set = (p: Values) => setValues((v: Values) => ({ ...v, ...p }));
  const rows = (list.data ?? []).filter((r) =>
    `${r.product?.name} ${r.customer?.name ?? ""} ${r.batch_no ?? ""} ${r.operator_name ?? ""}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );

  return (
    <>
      <PageHeader
        title="Production"
        description="Each batch draws raw material from purchase lots and adds finished stock."
        actions={
          isAdmin && (
            <Button variant="accent" onClick={openNew}>
              <Plus className="size-4" /> New batch
            </Button>
          )
        }
      />
      <Panel>
        <div className="border-b p-3">
          <Input className="max-w-xs" placeholder="Search…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b bg-muted/60 text-left text-xs uppercase tracking-wide text-muted-foreground">
              <th className="w-8" />
              <th className="px-3 py-2">Date</th>
              <th className="px-3 py-2">Batch</th>
              <th className="px-3 py-2">Product</th>
              <th className="px-3 py-2">Customer</th>
              <th className="px-3 py-2">Operator</th>
              <th className="px-3 py-2 text-right">Qty</th>
              <th className="px-3 py-2 text-right">Materials</th>
              {isAdmin && <th className="w-20" />}
            </tr>
          </thead>
          <tbody>
            {!list.isLoading && !rows.length && (
              <tr>
                <td colSpan={99} className="py-10 text-center text-muted-foreground">
                  No production batches yet.
                </td>
              </tr>
            )}
            {rows.map((r) => (
              <Fragment key={r.id}>
                <tr className="border-b hover:bg-muted/40">
                  <td className="pl-2">
                    <button aria-label="Show materials" onClick={() => setExpanded(expanded === r.id ? null : r.id)}>
                      {expanded === r.id ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
                    </button>
                  </td>
                  <td className="num px-3 py-2">{r.manufactured_on?.slice(0, 10) ?? "—"}</td>
                  <td className="num px-3 py-2">{r.batch_no ?? "—"}</td>
                  <td className="px-3 py-2 font-medium">{r.product?.name}</td>
                  <td className="px-3 py-2">{r.customer?.name ?? "—"}</td>
                  <td className="px-3 py-2">{r.operator_name ?? "—"}</td>
                  <td className="num px-3 py-2 text-right">
                    {qty(r.qty)} {r.unit}
                  </td>
                  <td className="num px-3 py-2 text-right">{r.materials?.length ?? 0}</td>
                  {isAdmin && (
                    <td className="whitespace-nowrap px-2 text-right">
                      <Button size="icon" variant="ghost" aria-label="Edit" onClick={() => openEdit(r)}>
                        <Pencil className="size-4" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label="Delete"
                        onClick={() => confirm("Delete this batch and its material usage?") && remove.mutate(r.id)}
                      >
                        <Trash2 className="size-4 text-destructive" />
                      </Button>
                    </td>
                  )}
                </tr>
                {expanded === r.id && (
                  <tr className="border-b bg-muted/30">
                    <td />
                    <td colSpan={99} className="px-3 py-3">
                      {(r.materials ?? []).length === 0 ? (
                        <span className="text-muted-foreground">No materials recorded.</span>
                      ) : (
                        <table className="w-full text-xs">
                          <thead className="text-muted-foreground">
                            <tr>
                              <th className="text-left">Material</th>
                              <th className="text-left">Supplier</th>
                              <th className="text-left">Lot batch</th>
                              <th className="text-right">Used</th>
                              <th className="text-right">Loss</th>
                              <th className="text-right">Returned to store</th>
                            </tr>
                          </thead>
                          <tbody>
                            {r.materials.map((m: any) => (
                              <tr key={m.id}>
                                <td>{m.product?.name}</td>
                                <td>{m.supplier?.name}</td>
                                <td className="num">{m.purchase?.batch_no ?? "—"}</td>
                                <td className="num text-right">{qty(m.used_qty)}</td>
                                <td className="num text-right">{qty(m.loss_qty)}</td>
                                <td className="num text-right">{qty(m.return_qty)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )}
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </Panel>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit batch" : "New production batch"}</DialogTitle>
          </DialogHeader>
          <form
            className="grid gap-4 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              save.mutate();
            }}
          >
            {[
              {
                name: "product_id",
                label: "Finished product",
                type: "select" as const,
                required: true,
                options: products.map((p: any) => ({ value: String(p.id), label: p.name, data: p })),
                onPick: (o: any, s: any) => o?.data && s({ unit: o.data.unit ?? "" }),
              },
              {
                name: "customer_id",
                label: "For customer (optional)",
                type: "select" as const,
                options: (lk.data?.customers ?? []).map((c: any) => ({ value: String(c.id), label: c.name })),
              },
              { name: "batch_no", label: "Batch no.", type: "text" as const },
              { name: "manufactured_on", label: "Manufacturing date", type: "date" as const },
              { name: "qty", label: "Quantity produced", type: "number" as const, required: true },
              { name: "unit", label: "Unit", type: "text" as const },
              { name: "operator_name", label: "Operator", type: "text" as const },
              { name: "status", label: "Active", type: "switch" as const },
              { name: "description", label: "Notes", type: "textarea" as const },
            ].map((f) => (
              <FieldInput key={f.name} field={f} values={values} set={set} />
            ))}

            <div className="sm:col-span-2">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-sm font-semibold">Raw materials used</h3>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setMats((m) => [...m, { purchase_id: "", used_qty: "", loss_qty: "", return_qty: "" }])}
                >
                  <Plus className="size-3" /> Add material
                </Button>
              </div>
              <div className="space-y-2">
                {mats.map((m, i) => {
                  const lot = lots.find((l) => String(l.purchase_id) === m.purchase_id);
                  const avail = lot ? Number(lot.available_qty) + (m.prev ?? 0) : 0;
                  const upd = (p: Partial<Mat>) => setMats((all) => all.map((x, j) => (j === i ? { ...x, ...p } : x)));
                  return (
                    <div key={i} className="grid grid-cols-[1fr_90px_90px_32px] items-start gap-2 rounded border p-2">
                      <div>
                        <Select value={m.purchase_id} onValueChange={(v) => upd({ purchase_id: v, prev: 0 })}>
                          <SelectTrigger>
                            <SelectValue placeholder="Choose purchase lot" />
                          </SelectTrigger>
                          <SelectContent>
                            {lots
                              .filter((l) => Number(l.available_qty) > 0 || String(l.purchase_id) === m.purchase_id)
                              .map((l) => (
                                <SelectItem key={l.purchase_id} value={String(l.purchase_id)}>
                                  {nameOf(lk.data?.products, l.product_id)} · {nameOf(lk.data?.suppliers, l.supplier_id)} ·
                                  batch {l.batch_no ?? "—"} · {qty(l.available_qty)} left
                                </SelectItem>
                              ))}
                          </SelectContent>
                        </Select>
                        {lot && <p className="mt-1 text-xs text-muted-foreground">{qty(avail)} {lot.unit} available</p>}
                      </div>
                      <Input
                        type="number"
                        step="any"
                        placeholder="Used"
                        aria-label="Used qty"
                        value={m.used_qty}
                        onChange={(e) => upd({ used_qty: e.target.value })}
                      />
                      <Input
                        type="number"
                        step="any"
                        placeholder="Loss"
                        aria-label="Loss qty"
                        value={m.loss_qty}
                        onChange={(e) => upd({ loss_qty: e.target.value })}
                      />
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        aria-label="Remove material"
                        onClick={() => setMats((all) => all.filter((_, j) => j !== i))}
                      >
                        <X className="size-4" />
                      </Button>
                    </div>
                  );
                })}
              </div>
            </div>
            <DialogFooter className="sm:col-span-2">
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={save.isPending}>
                {save.isPending ? "Saving…" : "Save batch"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
