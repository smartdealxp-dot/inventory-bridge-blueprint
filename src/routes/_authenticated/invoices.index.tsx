import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Download, Plus, Search } from "lucide-react";
import { PageHeader, Panel } from "@/components/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useMe } from "@/hooks/use-me";
import { rowsOf } from "@/lib/db";
import { downloadCsv, money } from "@/lib/stock";
import { pageHead } from "@/lib/meta";

export const Route = createFileRoute("/_authenticated/invoices/")({
  head: () => pageHead("Invoices", "GST and non-GST bills with automatic numbers."),
  component: InvoicesPage,
});

function InvoicesPage() {
  const me = useMe();
  const list = useQuery({
    queryKey: ["invoices"],
    queryFn: () => rowsOf("invoices", "*", (q) => q.order("id", { ascending: false })),
  });
  const [search, setSearch] = useState("");
  const rows = useMemo(() => {
    const s = search.trim().toLowerCase();
    return (list.data ?? []).filter((r) => !s || `${r.invoice_no} ${r.party_name} ${r.party_gstin ?? ""}`.toLowerCase().includes(s));
  }, [list.data, search]);
  const total = rows.reduce((a, r) => a + Number(r.grand_total), 0);

  return (
    <>
      <PageHeader
        title="Invoices"
        description="GST and non-GST bills. Numbers are generated automatically."
        actions={
          <>
            <Button
              variant="outline"
              disabled={!rows.length}
              onClick={() =>
                downloadCsv(
                  "invoices",
                  rows.map((r) => ({
                    invoice_no: r.invoice_no, date: r.invoice_date, type: r.invoice_type, party: r.party_name, gstin: r.party_gstin,
                    taxable: r.taxable_total, cgst: r.cgst_total, sgst: r.sgst_total, igst: r.igst_total, total: r.grand_total,
                  })),
                )
              }
            >
              <Download className="size-4" /> Export
            </Button>
            {me.data?.canManage && (
              <Button variant="accent" asChild>
                <Link to="/invoices/new"><Plus className="size-4" /> New invoice</Link>
              </Button>
            )}
          </>
        }
      />
      <Panel>
        <div className="flex flex-wrap items-center gap-3 border-b p-3">
          <div className="relative w-full max-w-xs">
            <Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
            <Input className="pl-8" placeholder="Invoice no., party, GSTIN…" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <span className="ml-auto text-xs text-muted-foreground num">{rows.length} invoices · ₹ {money(total)}</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-muted/60 text-left text-xs uppercase tracking-wide text-muted-foreground">
                <th className="px-3 py-2 font-medium">Invoice no.</th>
                <th className="px-3 py-2 font-medium">Date</th>
                <th className="px-3 py-2 font-medium">Party</th>
                <th className="px-3 py-2 font-medium">Type</th>
                <th className="px-3 py-2 text-right font-medium">Taxable</th>
                <th className="px-3 py-2 text-right font-medium">Tax</th>
                <th className="px-3 py-2 text-right font-medium">Total</th>
              </tr>
            </thead>
            <tbody>
              {list.isLoading && (
                <tr><td colSpan={7} className="px-3 py-8 text-center text-muted-foreground">Loading…</td></tr>
              )}
              {!list.isLoading && !rows.length && (
                <tr><td colSpan={7} className="px-3 py-10 text-center text-muted-foreground">No invoices yet.</td></tr>
              )}
              {rows.map((r) => (
                <tr key={r.id} className="border-b last:border-0 hover:bg-muted/40">
                  <td className="num px-3 py-2">
                    <Link to="/invoices/$id" params={{ id: String(r.id) }} className="font-semibold underline-offset-2 hover:underline">
                      {r.invoice_no}
                    </Link>
                  </td>
                  <td className="px-3 py-2">{r.invoice_date}</td>
                  <td className="px-3 py-2">
                    <div className="font-medium">{r.party_name}</div>
                    {r.party_gstin && <div className="num text-xs text-muted-foreground">{r.party_gstin}</div>}
                  </td>
                  <td className="px-3 py-2">
                    <Badge variant={r.invoice_type === "gst" ? "secondary" : "outline"}>{r.invoice_type === "gst" ? "GST" : "Non-GST"}</Badge>
                  </td>
                  <td className="num px-3 py-2 text-right">{money(r.taxable_total)}</td>
                  <td className="num px-3 py-2 text-right">{money(Number(r.cgst_total) + Number(r.sgst_total) + Number(r.igst_total))}</td>
                  <td className="num px-3 py-2 text-right font-semibold">{money(r.grand_total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </>
  );
}
