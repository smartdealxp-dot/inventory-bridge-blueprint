/* eslint-disable @typescript-eslint/no-explicit-any */
import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader, Panel } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { loadMasters, nameOf } from "@/lib/lookups";
import { downloadCsv, money, qty } from "@/lib/stock";
import { pageHead } from "@/lib/meta";

export const Route = createFileRoute("/_authenticated/reports")({
  head: () => pageHead("Reports", "Stock, purchase, sales and return reports with CSV export."),
  component: Reports,
});

type Tab = "raw" | "finished" | "purchases" | "purchase_returns" | "sales" | "sales_returns";

async function fetchAll(table: string, select = "*") {
  const { data, error } = await (supabase as any).from(table).select(select);
  if (error) throw error;
  return (data ?? []) as any[];
}

function Reports() {
  const [tab, setTab] = useState<Tab>("raw");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [q, setQ] = useState("");

  const data = useQuery({
    queryKey: ["stock", "reports"],
    queryFn: async () => {
      const [m, raw, fin, pur, pret, sal, sret] = await Promise.all([
        loadMasters(),
        fetchAll("purchase_stock"),
        fetchAll("production_stock"),
        fetchAll("purchases"),
        fetchAll("purchase_returns"),
        fetchAll("sales"),
        fetchAll("sales_returns"),
      ]);
      return { m, raw, fin, pur, pret, sal, sret };
    },
  });

  const rows: Record<string, any>[] = useMemo(() => {
    const d = data.data;
    if (!d) return [];
    const P = (id: any) => nameOf(d.m.products, id);
    const S = (id: any) => nameOf(d.m.suppliers, id);
    const C = (id: any) => nameOf(d.m.customers, id);
    const inRange = (date?: string | null) =>
      (!from || (date ?? "") >= from) && (!to || (date ?? "").slice(0, 10) <= to);
    let out: Record<string, any>[] = [];
    if (tab === "raw")
      out = d.raw
        .filter((r) => inRange(r.purchase_date))
        .map((r) => ({
          Material: P(r.product_id),
          Supplier: S(r.supplier_id),
          Batch: r.batch_no,
          Purchased: r.purchase_date,
          Expiry: r.expiry_date,
          "Purchased qty": Number(r.purchased_qty),
          Returned: Number(r.returned_qty),
          Used: Number(r.used_qty),
          "In stock": Number(r.available_qty),
          Unit: r.unit,
          "Stock value": Number(r.available_qty) * Number(r.price ?? 0),
        }));
    if (tab === "finished")
      out = d.fin
        .filter((r) => inRange(r.manufactured_on))
        .map((r) => ({
          Product: P(r.product_id),
          Batch: r.batch_no,
          Manufactured: r.manufactured_on?.slice(0, 10),
          Produced: Number(r.produced_qty),
          Sold: Number(r.sold_qty),
          Returned: Number(r.returned_qty),
          "In stock": Number(r.available_qty),
          Unit: r.unit,
        }));
    if (tab === "purchases")
      out = d.pur
        .filter((r) => inRange(r.purchase_date))
        .map((r) => ({
          Date: r.purchase_date,
          Material: P(r.product_id),
          Supplier: S(r.supplier_id),
          Invoice: r.invoice_no,
          Batch: r.batch_no,
          Qty: Number(r.qty),
          Price: Number(r.price),
          Amount: Number(r.qty) * Number(r.price),
        }));
    if (tab === "purchase_returns")
      out = d.pret
        .filter((r) => inRange(r.created_at))
        .map((r) => ({
          Date: r.created_at?.slice(0, 10),
          Material: P(r.product_id),
          Supplier: S(r.supplier_id),
          Invoice: r.invoice_no,
          Qty: Number(r.return_qty),
          Amount: Number(r.return_qty) * Number(r.price),
          Reason: r.description,
        }));
    if (tab === "sales")
      out = d.sal
        .filter((r) => inRange(r.sale_date))
        .map((r) => ({
          Date: r.sale_date,
          Invoice: r.invoice_no,
          Customer: C(r.customer_id),
          Product: P(r.product_id),
          Qty: Number(r.qty),
          Price: Number(r.price),
          Amount: Number(r.qty) * Number(r.price),
        }));
    if (tab === "sales_returns")
      out = d.sret
        .filter((r) => inRange(r.created_at))
        .map((r) => ({
          Date: r.created_at?.slice(0, 10),
          Invoice: r.invoice_no,
          Customer: C(r.customer_id),
          Product: P(r.product_id),
          Qty: Number(r.return_qty),
          Amount: Number(r.return_qty) * Number(r.price),
          Reason: r.description,
        }));
    const s = q.toLowerCase();
    return s ? out.filter((r) => Object.values(r).join(" ").toLowerCase().includes(s)) : out;
  }, [data.data, tab, from, to, q]);

  const headers = rows[0] ? Object.keys(rows[0]) : [];
  const isMoney = (h: string) => /amount|price|value/i.test(h);

  return (
    <>
      <PageHeader
        title="Reports"
        description="Live stock and movement reports."
        actions={
          <Button variant="outline" disabled={!rows.length} onClick={() => downloadCsv(`report-${tab}`, rows)}>
            <Download className="size-4" /> Export CSV
          </Button>
        }
      />
      <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)} className="mb-4">
        <TabsList className="flex-wrap">
          <TabsTrigger value="raw">Raw stock</TabsTrigger>
          <TabsTrigger value="finished">Finished stock</TabsTrigger>
          <TabsTrigger value="purchases">Purchases</TabsTrigger>
          <TabsTrigger value="purchase_returns">Purchase returns</TabsTrigger>
          <TabsTrigger value="sales">Sales</TabsTrigger>
          <TabsTrigger value="sales_returns">Sales returns</TabsTrigger>
        </TabsList>
      </Tabs>
      <Panel>
        <div className="flex flex-wrap items-center gap-3 border-b p-3 text-sm">
          <Input className="max-w-xs" placeholder="Filter…" value={q} onChange={(e) => setQ(e.target.value)} />
          <label className="flex items-center gap-2">
            From <Input type="date" className="w-40" value={from} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label className="flex items-center gap-2">
            To <Input type="date" className="w-40" value={to} onChange={(e) => setTo(e.target.value)} />
          </label>
          <span className="num ml-auto text-xs text-muted-foreground">{rows.length} rows</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-muted/60 text-left text-xs uppercase tracking-wide text-muted-foreground">
                {headers.map((h) => (
                  <th key={h} className="px-3 py-2 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {!rows.length && (
                <tr>
                  <td className="py-10 text-center text-muted-foreground" colSpan={99}>
                    {data.isLoading ? "Loading…" : "Nothing to show for these filters."}
                  </td>
                </tr>
              )}
              {rows.map((r, i) => (
                <tr key={i} className="border-b last:border-0">
                  {headers.map((h) => (
                    <td key={h} className={`px-3 py-2 ${typeof r[h] === "number" ? "num text-right" : ""}`}>
                      {typeof r[h] === "number" ? (isMoney(h) ? money(r[h]) : qty(r[h])) : (r[h] ?? "—")}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </>
  );
}
