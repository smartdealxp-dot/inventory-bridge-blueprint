import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { PageHeader, Panel } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { rowsOf } from "@/lib/db";
import { pageHead } from "@/lib/meta";
import { downloadCsv, qty } from "@/lib/stock";

export const Route = createFileRoute("/_authenticated/reports")({
  head: () => pageHead("Reports", "Stock by lot, batch and product with CSV export."),
  component: Reports,
});

type Report = { key: string; label: string; cols: string[]; rows: Record<string, unknown>[] };

async function load(): Promise<Report[]> {
  const [lots, batches, products, suppliers] = await Promise.all([
    rowsOf("purchase_stock", "*", (q) => q.order("purchase_date", { ascending: true })),
    rowsOf("production_stock", "*", (q) => q.order("manufactured_on", { ascending: true })),
    rowsOf("products", "id,name,type,unit"),
    rowsOf("suppliers", "id,name"),
  ]);
  const pn = new Map(products.map((p) => [p.id, p]));
  const sn = new Map(suppliers.map((p) => [p.id, p.name]));
  const raw = lots.map((l) => ({
    material: pn.get(l.product_id)?.name,
    lot: l.batch_no,
    supplier: sn.get(l.supplier_id),
    purchased_on: l.purchase_date,
    expiry: l.expiry_date,
    purchased: Number(l.purchased_qty),
    returned: Number(l.returned_qty),
    used: Number(l.used_qty),
    available: Number(l.available_qty),
    unit: l.unit,
  }));
  const fg = batches.map((b) => ({
    product: pn.get(b.product_id)?.name,
    batch: b.batch_no,
    made_on: b.manufactured_on?.slice(0, 10),
    produced: Number(b.produced_qty),
    sold: Number(b.sold_qty),
    returned: Number(b.returned_qty),
    available: Number(b.available_qty),
    unit: b.unit,
  }));
  const summary = new Map<string, { product: string; type: string; in: number; out: number; available: number }>();
  for (const l of lots) {
    const p = pn.get(l.product_id);
    const s = summary.get(`r${l.product_id}`) ?? { product: p?.name, type: "Raw material", in: 0, out: 0, available: 0 };
    s.in += Number(l.purchased_qty);
    s.out += Number(l.used_qty) + Number(l.returned_qty);
    s.available += Number(l.available_qty);
    summary.set(`r${l.product_id}`, s);
  }
  for (const b of batches) {
    const p = pn.get(b.product_id);
    const s = summary.get(`f${b.product_id}`) ?? { product: p?.name, type: "Finished good", in: 0, out: 0, available: 0 };
    s.in += Number(b.produced_qty) + Number(b.returned_qty);
    s.out += Number(b.sold_qty);
    s.available += Number(b.available_qty);
    summary.set(`f${b.product_id}`, s);
  }
  const sum = [...summary.values()];
  return [
    { key: "summary", label: "Stock by product", cols: ["product", "type", "in", "out", "available"], rows: sum },
    { key: "raw", label: "Raw material lots", cols: Object.keys(raw[0] ?? { material: 0, lot: 0, supplier: 0, available: 0 }), rows: raw },
    { key: "fg", label: "Finished batches", cols: Object.keys(fg[0] ?? { product: 0, batch: 0, available: 0 }), rows: fg },
  ];
}

function Reports() {
  const d = useQuery({ queryKey: ["stock", "reports"], queryFn: load });
  const [tab, setTab] = useState("summary");
  const r = d.data?.find((x) => x.key === tab);
  return (
    <>
      <PageHeader
        title="Reports"
        description="Lots are listed oldest first, so the top rows are the ones to use next."
        actions={
          <Button variant="outline" disabled={!r?.rows.length} onClick={() => r && downloadCsv(`${r.key}-stock`, r.rows)}>
            <Download className="size-4" /> Export CSV
          </Button>
        }
      />
      <Tabs value={tab} onValueChange={setTab} className="mb-4">
        <TabsList>
          {(d.data ?? []).map((x) => (
            <TabsTrigger key={x.key} value={x.key}>
              {x.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <Panel className="overflow-x-auto">
        {d.isLoading && <p className="p-6 text-center text-sm text-muted-foreground">Loading…</p>}
        {d.error && <p className="p-6 text-center text-sm text-destructive">{(d.error as Error).message}</p>}
        {r && (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-muted/60 text-left text-xs uppercase tracking-wide text-muted-foreground">
                {r.cols.map((c) => (
                  <th key={c} className="px-3 py-2 font-medium">{c.replace(/_/g, " ")}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {!r.rows.length && (
                <tr>
                  <td colSpan={99} className="px-3 py-10 text-center text-muted-foreground">No records yet.</td>
                </tr>
              )}
              {r.rows.map((row, i) => (
                <tr key={i} className="border-b last:border-0">
                  {r.cols.map((c) => (
                    <td key={c} className={`px-3 py-2 ${typeof row[c] === "number" ? "num text-right" : ""}`}>
                      {typeof row[c] === "number" ? qty(row[c] as number) : String(row[c] ?? "—")}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>
    </>
  );
}
