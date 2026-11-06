/* eslint-disable @typescript-eslint/no-explicit-any */
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { PageHeader, Panel, Stat } from "@/components/app-shell";
import { byMonth, loadInsights } from "@/lib/insights";
import { nameOf } from "@/lib/lookups";
import { money, qty } from "@/lib/stock";
import { pageHead } from "@/lib/meta";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => pageHead("Dashboard", "Stock levels, sales and purchases at a glance."),
  component: Dashboard,
});

function Dashboard() {
  const d = useQuery({ queryKey: ["stock", "insights"], queryFn: loadInsights });
  const x = d.data;
  const rawValue = (x?.raw ?? []).reduce((a, r) => a + Number(r.available_qty) * Number(r.price ?? 0), 0);
  const finUnits = (x?.fin ?? []).reduce((a, r) => a + Number(r.available_qty), 0);
  const salesValue = (x?.sal ?? []).reduce((a, r) => a + Number(r.qty) * Number(r.price), 0);
  const purValue = (x?.pur ?? []).reduce((a, r) => a + Number(r.qty) * Number(r.price), 0);
  const sales = byMonth(x?.sal ?? [], "sale_date", (r) => Number(r.qty) * Number(r.price));
  const today = new Date().toISOString().slice(0, 10);
  const soon = new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10);
  const expiring = (x?.raw ?? [])
    .filter((r) => r.expiry_date && r.expiry_date <= soon && Number(r.available_qty) > 0)
    .sort((a, b) => a.expiry_date.localeCompare(b.expiry_date))
    .slice(0, 6);
  const low = (x?.raw ?? []).filter((r) => Number(r.available_qty) <= 0).length;

  return (
    <>
      <PageHeader title="Dashboard" description="Where your stock stands right now." />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Raw stock value" value={money(rawValue)} tone="accent" />
        <Stat label="Finished units in stock" value={qty(finUnits)} tone="success" />
        <Stat label="Total sales" value={money(salesValue)} />
        <Stat label="Total purchases" value={money(purValue)} tone="warning" />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Panel className="p-4 lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold">Sales by month</h2>
            <Link to="/analysis" className="text-xs text-muted-foreground hover:text-foreground">
              Full analysis →
            </Link>
          </div>
          <div className="h-64">
            {sales.length ? (
              <ResponsiveContainer>
                <AreaChart data={sales}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="month" fontSize={12} stroke="var(--muted-foreground)" />
                  <YAxis fontSize={12} stroke="var(--muted-foreground)" />
                  <Tooltip formatter={(v: number) => money(v)} />
                  <Area type="monotone" dataKey="total" stroke="var(--chart-1)" fill="var(--chart-1)" fillOpacity={0.2} />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="grid h-full place-items-center text-sm text-muted-foreground">No sales recorded yet.</div>
            )}
          </div>
        </Panel>
        <Panel className="p-4">
          <h2 className="mb-3 font-semibold">Expiring within 30 days</h2>
          {expiring.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nothing expiring soon.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {expiring.map((r: any) => (
                <li key={r.purchase_id} className="flex justify-between gap-2 border-b pb-2 last:border-0">
                  <span>
                    {nameOf(x?.m.products, r.product_id)}
                    <span className="block text-xs text-muted-foreground">batch {r.batch_no ?? "—"}</span>
                  </span>
                  <span className={`num text-right ${r.expiry_date < today ? "text-destructive" : ""}`}>
                    {r.expiry_date}
                    <span className="block text-xs text-muted-foreground">{qty(r.available_qty)} left</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-4 text-xs text-muted-foreground">{low} purchase lots fully used or returned.</p>
        </Panel>
      </div>
    </>
  );
}
