import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { PageHeader, Panel } from "@/components/app-shell";
import { rowsOf } from "@/lib/db";
import { pageHead } from "@/lib/meta";

export const Route = createFileRoute("/_authenticated/analysis")({
  head: () => pageHead("Analysis", "Monthly purchase and sales value trends."),
  component: Analysis,
});

async function load() {
  const since = new Date();
  since.setMonth(since.getMonth() - 11, 1);
  const from = since.toISOString().slice(0, 10);
  const [purchases, sales] = await Promise.all([
    rowsOf("purchases", "qty,price,purchase_date,created_at"),
    rowsOf("sales", "qty,price,sale_date,created_at"),
  ]);
  const months: { month: string; purchases: number; sales: number }[] = [];
  for (let i = 0; i < 12; i++) {
    const d = new Date(since);
    d.setMonth(since.getMonth() + i);
    months.push({ month: d.toISOString().slice(0, 7), purchases: 0, sales: 0 });
  }
  const add = (rows: Record<string, unknown>[], dateKey: string, key: "purchases" | "sales") => {
    for (const r of rows) {
      const date = String(r[dateKey] ?? r["created_at"] ?? "").slice(0, 10);
      if (date < from) continue;
      const m = months.find((x) => x.month === date.slice(0, 7));
      if (m) m[key] += Number(r["qty"]) * Number(r["price"]);
    }
  };
  add(purchases, "purchase_date", "purchases");
  add(sales, "sale_date", "sales");
  return months;
}

function Analysis() {
  const d = useQuery({ queryKey: ["stock", "analysis"], queryFn: load });
  return (
    <>
      <PageHeader title="Analysis" description="Purchase and sales value over the last 12 months (₹)." />
      <Panel className="p-4">
        {d.error && <p className="text-sm text-destructive">{(d.error as Error).message}</p>}
        <div className="h-80">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={d.data ?? []}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="month" tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 12 }} />
              <Tooltip />
              <Legend />
              <Bar dataKey="purchases" name="Purchases" fill="var(--primary)" />
              <Bar dataKey="sales" name="Sales" fill="var(--accent)" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Panel>
    </>
  );
}
