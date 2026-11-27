import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Download } from "lucide-react";
import { PageHeader, Panel, Stat } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { rowsOf } from "@/lib/db";
import { pageHead } from "@/lib/meta";
import { buildAnalytics, type AnalyticsData } from "@/lib/analytics";
import { downloadExcel, money, qty } from "@/lib/stock";

export const Route = createFileRoute("/_authenticated/analysis")({
  head: () => pageHead("Analysis", "Sales, purchases, returns and product performance analytics."),
  component: Analysis,
});

async function load(): Promise<AnalyticsData> {
  const [sales, purchases, salesReturns, purchaseReturns] = await Promise.all([
    rowsOf(
      "sales",
      "qty,price,sale_date,created_at,product_id,customer_id,product:products(name),customer:customers(name)",
    ),
    rowsOf("purchases", "qty,price,purchase_date,created_at"),
    rowsOf(
      "sales_returns",
      "return_qty,price,created_at,product_id,customer_id,product:products(name),customer:customers(name)",
    ),
    rowsOf("purchase_returns", "return_qty,price,created_at"),
  ]);
  return { sales, purchases, salesReturns, purchaseReturns };
}

function isoDate(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function Analysis() {
  const d = useQuery({ queryKey: ["stock", "analysis"], queryFn: load });
  const today = isoDate(new Date());
  const defaultFrom = isoDate(new Date(new Date().getFullYear(), new Date().getMonth() - 11, 1));
  const [from, setFrom] = useState(defaultFrom);
  const [to, setTo] = useState(today);
  const invalidRange = !!from && !!to && from > to;
  const result = useMemo(
    () => (d.data && !invalidRange ? buildAnalytics(d.data, from, to) : null),
    [d.data, from, to, invalidRange],
  );

  const setDays = (days: number | null) => {
    const end = new Date();
    setTo(isoDate(end));
    setFrom(
      days === null
        ? ""
        : isoDate(new Date(end.getFullYear(), end.getMonth(), end.getDate() - days + 1)),
    );
  };

  return (
    <>
      <PageHeader
        title="Advanced analytics"
        description="Compare sales, purchases and returns, and identify your best-performing products and customers."
        actions={
          <Button
            variant="outline"
            disabled={!result?.months.length}
            onClick={() => result && downloadExcel("analytics-monthly", result.months)}
          >
            <Download className="size-4" /> Export trend
          </Button>
        }
      />

      <Panel className="mb-4 flex flex-wrap items-end gap-3 p-3">
        <label className="grid gap-1 text-xs text-muted-foreground">
          From
          <Input
            type="date"
            value={from}
            max={to || undefined}
            onChange={(event) => setFrom(event.target.value)}
          />
        </label>
        <label className="grid gap-1 text-xs text-muted-foreground">
          To
          <Input
            type="date"
            value={to}
            min={from || undefined}
            max={today}
            onChange={(event) => setTo(event.target.value)}
          />
        </label>
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" variant="outline" onClick={() => setDays(30)}>
            30 days
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => setDays(90)}>
            90 days
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => setDays(365)}>
            12 months
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => setDays(null)}>
            All time
          </Button>
        </div>
      </Panel>

      {invalidRange && (
        <Panel className="mb-4 p-4 text-sm text-destructive">
          The start date must be on or before the end date.
        </Panel>
      )}
      {d.error && (
        <Panel className="mb-4 p-4 text-sm text-destructive">{(d.error as Error).message}</Panel>
      )}
      {d.isLoading && (
        <Panel className="mb-4 p-6 text-center text-sm text-muted-foreground">
          Loading analytics…
        </Panel>
      )}

      {result && (
        <>
          <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Stat label="Net sales" value={`₹${money(result.netSales)}`} tone="success" />
            <Stat label="Net purchases" value={`₹${money(result.netPurchases)}`} tone="accent" />
            <Stat
              label="Sales returns"
              value={`₹${money(result.salesReturnValue)}`}
              tone="warning"
            />
            <Stat label="Purchase returns" value={`₹${money(result.purchaseReturnValue)}`} />
          </div>

          <div className="mb-4 grid gap-4 xl:grid-cols-[1.5fr_1fr]">
            <Panel className="min-w-0 overflow-hidden">
              <div className="border-b p-4">
                <h2 className="font-semibold">Monthly net value</h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  Sales and purchases after returns · sale entries: {result.salesEntries} · purchase
                  entries: {result.purchaseEntries}
                </p>
              </div>
              <div className="h-80 p-3 pt-5">
                {result.months.length ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={result.months}
                      margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke="var(--border)"
                        vertical={false}
                      />
                      <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                      <YAxis
                        width={62}
                        tick={{ fontSize: 10 }}
                        tickFormatter={(value: number) =>
                          value >= 1000 ? `₹${Math.round(value / 1000)}k` : `₹${value}`
                        }
                      />
                      <Tooltip formatter={(value, name) => [`₹${money(Number(value))}`, name]} />
                      <Legend />
                      <Bar dataKey="netSales" name="Net sales" fill="var(--chart-1)" />
                      <Bar dataKey="netPurchases" name="Net purchases" fill="var(--chart-2)" />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <p className="grid h-full place-items-center text-sm text-muted-foreground">
                    No transactions in this date range.
                  </p>
                )}
              </div>
            </Panel>

            <Panel className="overflow-hidden">
              <div className="border-b p-4">
                <h2 className="font-semibold">Period totals</h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  Recorded quantities and transaction rows
                </p>
              </div>
              <div className="divide-y">
                <MetricRow label="Sales quantity" value={qty(result.salesQuantity)} />
                <MetricRow label="Purchase quantity" value={qty(result.purchaseQuantity)} />
                <MetricRow label="Sales records" value={String(result.salesEntries)} />
                <MetricRow label="Purchase records" value={String(result.purchaseEntries)} />
                <MetricRow
                  label="Sales return credits"
                  value={`₹${money(result.salesReturnValue)}`}
                />
                <MetricRow
                  label="Purchase return credits"
                  value={`₹${money(result.purchaseReturnValue)}`}
                />
              </div>
              <p className="px-4 pb-4 text-xs text-muted-foreground">
                Net values subtract recorded returns. They are not profit figures.
              </p>
            </Panel>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <RankedTable
              title="Top products by net sales"
              rows={result.topProducts}
              quantityLabel="Net qty"
            />
            <RankedTable
              title="Top customers by net sales"
              rows={result.topCustomers}
              quantityLabel="Sales value"
              valueOnly
            />
          </div>
        </>
      )}
    </>
  );
}

function MetricRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="num font-medium">{value}</span>
    </div>
  );
}

function RankedTable({
  title,
  rows,
  quantityLabel,
  valueOnly = false,
}: {
  title: string;
  rows: { name: string; quantity: number; value: number }[];
  quantityLabel: string;
  valueOnly?: boolean;
}) {
  return (
    <Panel className="overflow-hidden">
      <div className="border-b p-4">
        <h2 className="font-semibold">{title}</h2>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b bg-muted/60 text-left text-xs uppercase tracking-wide text-muted-foreground">
              <th className="px-3 py-2 font-medium">#</th>
              <th className="px-3 py-2 font-medium">Name</th>
              {!valueOnly && <th className="px-3 py-2 text-right font-medium">{quantityLabel}</th>}
              <th className="px-3 py-2 text-right font-medium">Net value</th>
            </tr>
          </thead>
          <tbody>
            {!rows.length && (
              <tr>
                <td colSpan={4} className="px-3 py-8 text-center text-muted-foreground">
                  No data for this period.
                </td>
              </tr>
            )}
            {rows.map((row, index) => (
              <tr key={`${row.name}-${index}`} className="border-b last:border-0">
                <td className="num px-3 py-2 text-muted-foreground">{index + 1}</td>
                <td className="px-3 py-2 font-medium">{row.name}</td>
                {!valueOnly && <td className="num px-3 py-2 text-right">{qty(row.quantity)}</td>}
                <td className="num px-3 py-2 text-right">₹{money(row.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}
