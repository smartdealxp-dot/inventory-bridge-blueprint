import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { PageHeader, Panel, Stat } from "@/components/app-shell";
import { Badge } from "@/components/ui/badge";
import { rowsOf, sumBy } from "@/lib/db";
import { pageHead } from "@/lib/meta";
import { money, qty } from "@/lib/stock";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => pageHead("Dashboard", "Stock, production and sales at a glance."),
  component: Dashboard,
});

async function load() {
  const monthStart = new Date();
  monthStart.setDate(1);
  const since = monthStart.toISOString().slice(0, 10);
  const [lots, batches, products, sales] = await Promise.all([
    rowsOf("purchase_stock"),
    rowsOf("production_stock"),
    rowsOf("products", "id,name,type"),
    rowsOf("sales", "*, customer:customers(name), product:products(name)", (q) => q.order("id", { ascending: false }).limit(200)),
  ]);
  const pn = new Map(products.map((p) => [p.id, p.name]));
  const today = Date.now();
  const expiring = lots
    .filter((l) => l.expiry_date && Number(l.available_qty) > 0)
    .map((l) => ({ ...l, name: pn.get(l.product_id), days: Math.ceil((new Date(l.expiry_date).getTime() - today) / 86_400_000) }))
    .filter((l) => l.days <= 30)
    .sort((a, b) => a.days - b.days);
  const monthSales = sales.filter((s) => (s.sale_date ?? s.created_at?.slice(0, 10)) >= since);
  return {
    rawLots: lots.filter((l) => Number(l.available_qty) > 0).length,
    rawQty: sumBy(lots, "available_qty"),
    fgQty: sumBy(batches, "available_qty"),
    batches: batches.filter((b) => Number(b.available_qty) > 0).length,
    monthValue: monthSales.reduce((a, s) => a + Number(s.qty) * Number(s.price), 0),
    expiring,
    recent: sales.slice(0, 8),
  };
}

function Dashboard() {
  const d = useQuery({ queryKey: ["dashboard"], queryFn: load });
  const v = d.data;
  return (
    <>
      <PageHeader title="Dashboard" description="Live stock across raw material lots and finished batches." />
      {d.error && <Panel className="mb-4 p-4 text-sm text-destructive">{(d.error as Error).message}</Panel>}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Raw material on hand" value={v ? qty(v.rawQty) : "…"} />
        <Stat label="Open purchase lots" value={v ? v.rawLots : "…"} tone="accent" />
        <Stat label="Finished goods on hand" value={v ? qty(v.fgQty) : "…"} tone="success" />
        <Stat label="Sales this month" value={v ? `₹${money(v.monthValue)}` : "…"} tone="warning" />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Panel>
          <div className="flex items-center justify-between border-b px-4 py-3">
            <h2 className="font-semibold">Expiring within 30 days</h2>
            <Link to="/purchases" className="text-xs text-muted-foreground hover:underline">All lots</Link>
          </div>
          <ul className="divide-y text-sm">
            {v && !v.expiring.length && <li className="px-4 py-6 text-center text-muted-foreground">Nothing expiring soon.</li>}
            {v?.expiring.slice(0, 8).map((l) => (
              <li key={l.purchase_id} className="flex items-center justify-between px-4 py-2">
                <span>
                  <span className="font-medium">{l.name}</span> <span className="num text-xs text-muted-foreground">lot {l.batch_no}</span>
                </span>
                <span className="flex items-center gap-2">
                  <span className="num">{qty(l.available_qty)}</span>
                  <Badge variant={l.days < 0 ? "destructive" : "outline"}>{l.days < 0 ? "Expired" : `${l.days}d`}</Badge>
                </span>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel>
          <div className="flex items-center justify-between border-b px-4 py-3">
            <h2 className="font-semibold">Recent sales</h2>
            <Link to="/sales" className="text-xs text-muted-foreground hover:underline">All sales</Link>
          </div>
          <ul className="divide-y text-sm">
            {v && !v.recent.length && <li className="px-4 py-6 text-center text-muted-foreground">No sales yet.</li>}
            {v?.recent.map((s) => (
              <li key={s.id} className="flex items-center justify-between px-4 py-2">
                <span>
                  <span className="font-medium">{s.customer?.name}</span>{" "}
                  <span className="text-xs text-muted-foreground">{s.product?.name}</span>
                </span>
                <span className="num">₹{money(Number(s.qty) * Number(s.price))}</span>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </>
  );
}
