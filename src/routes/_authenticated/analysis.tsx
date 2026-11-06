import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { PageHeader, Panel } from "@/components/app-shell";
import { byMonth, loadInsights, topBy } from "@/lib/insights";
import { money } from "@/lib/stock";
import { pageHead } from "@/lib/meta";

export const Route = createFileRoute("/_authenticated/analysis")({
  head: () => pageHead("Analysis", "Purchase and sales trends, top products, suppliers and customers."),
  component: Analysis,
});

function Analysis() {
  const d = useQuery({ queryKey: ["stock", "insights"], queryFn: loadInsights });
  const x = d.data;
  const val = (r: { qty: number; price: number }) => Number(r.qty) * Number(r.price);
  const sMonths = byMonth(x?.sal ?? [], "sale_date", val);
  const pMonths = byMonth(x?.pur ?? [], "purchase_date", val);
  const months = [...new Set([...sMonths, ...pMonths].map((m) => m.month))].sort().map((month) => ({
    month,
    Sales: sMonths.find((m) => m.month === month)?.total ?? 0,
    Purchases: pMonths.find((m) => m.month === month)?.total ?? 0,
  }));
  const topProducts = topBy(x?.sal ?? [], "product_id", val, x?.m.products ?? []);
  const topCustomers = topBy(x?.sal ?? [], "customer_id", val, x?.m.customers ?? []);
  const topSuppliers = topBy(x?.pur ?? [], "supplier_id", val, x?.m.suppliers ?? []);

  return (
    <>
      <PageHeader title="Analysis" description="Trends across purchases and sales." />
      <Panel className="p-4">
        <h2 className="mb-3 font-semibold">Purchases vs sales by month</h2>
        <div className="h-72">
          <ResponsiveContainer>
            <LineChart data={months}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="month" fontSize={12} stroke="var(--muted-foreground)" />
              <YAxis fontSize={12} stroke="var(--muted-foreground)" />
              <Tooltip formatter={(v: number) => money(v)} />
              <Legend />
              <Line type="monotone" dataKey="Sales" stroke="var(--chart-1)" strokeWidth={2} />
              <Line type="monotone" dataKey="Purchases" stroke="var(--chart-2)" strokeWidth={2} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </Panel>
      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        {[
          { t: "Top products by sales", data: topProducts, c: "var(--chart-1)" },
          { t: "Top customers", data: topCustomers, c: "var(--chart-3)" },
          { t: "Top suppliers by spend", data: topSuppliers, c: "var(--chart-2)" },
        ].map((b) => (
          <Panel key={b.t} className="p-4">
            <h2 className="mb-3 font-semibold">{b.t}</h2>
            <div className="h-60">
              {b.data.length ? (
                <ResponsiveContainer>
                  <BarChart data={b.data} layout="vertical" margin={{ left: 10 }}>
                    <XAxis type="number" hide />
                    <YAxis type="category" dataKey="name" width={100} fontSize={12} stroke="var(--muted-foreground)" />
                    <Tooltip formatter={(v: number) => money(v)} />
                    <Bar dataKey="total" fill={b.c} radius={[0, 3, 3, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="grid h-full place-items-center text-sm text-muted-foreground">No data yet.</div>
              )}
            </div>
          </Panel>
        ))}
      </div>
    </>
  );
}
