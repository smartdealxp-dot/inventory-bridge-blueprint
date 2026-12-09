import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowRight,
  Barcode,
  Boxes,
  CalendarDays,
  Factory,
  FileSpreadsheet,
  Package,
  Receipt,
  ShoppingCart,
  Undo2,
} from "lucide-react";
import { useMe } from "@/hooks/use-me";
import { PageHeader, Panel } from "@/components/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { rowsOf } from "@/lib/db";
import { pageHead } from "@/lib/meta";
import { money, qty } from "@/lib/stock";
import { canAccessPath } from "@/lib/access";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => pageHead("Dashboard", "Inventory, activity and sales performance at a glance."),
  component: Dashboard,
});

const dateKey = (value: unknown) => String(value ?? "").slice(0, 10);
const monthKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
const monthLabel = (key: string) =>
  new Date(`${key}-01T00:00:00`).toLocaleDateString("en-IN", { month: "short" });

async function load() {
  const [lots, batches, sales, purchases, saleReturns, purchaseReturns] = await Promise.all([
    rowsOf("purchase_stock"),
    rowsOf("production_stock"),
    rowsOf("sales", "*, customer:customers(name), product:products(name)", (q) =>
      q.order("id", { ascending: false }),
    ),
    rowsOf("purchases", "*, supplier:suppliers(name), product:products(name)", (q) =>
      q.order("id", { ascending: false }),
    ),
    rowsOf("sales_returns", "*, customer:customers(name), product:products(name)", (q) =>
      q.order("id", { ascending: false }),
    ),
    rowsOf("purchase_returns", "*, supplier:suppliers(name), product:products(name)", (q) =>
      q.order("id", { ascending: false }),
    ),
  ]);
  const today = new Date();
  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const currentMonth = monthKey(today);
  const months = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(today.getFullYear(), today.getMonth() - 5 + index, 1);
    return { key: monthKey(date), month: monthLabel(monthKey(date)), purchases: 0, sales: 0 };
  });
  const chartByMonth = new Map(months.map((month) => [month.key, month]));
  const amount = (row: Record<string, unknown>, quantityKey: string) =>
    Number(row[quantityKey] ?? 0) * Number(row["price"] ?? 0);

  for (const purchase of purchases) {
    const month = chartByMonth.get(
      dateKey(purchase.purchase_date ?? purchase.created_at).slice(0, 7),
    );
    if (month) month.purchases += amount(purchase, "qty");
  }
  for (const sale of sales) {
    const month = chartByMonth.get(dateKey(sale.sale_date ?? sale.created_at).slice(0, 7));
    if (month) month.sales += amount(sale, "qty");
  }

  const expiring = lots
    .filter((lot) => lot.expiry_date && Number(lot.available_qty) > 0)
    .map((lot) => ({
      ...lot,
      days: Math.ceil(
        (new Date(`${dateKey(lot.expiry_date)}T00:00:00`).getTime() - todayStart) / 86_400_000,
      ),
    }))
    .filter((lot) => lot.days <= 30)
    .sort((a, b) => a.days - b.days);

  const activity = [
    ...sales.map((row) => ({
      key: `sale-${row.id}`,
      kind: "Sale",
      to: "/sales" as const,
      party: row.customer?.name,
      product: row.product?.name,
      date: row.created_at ?? row.sale_date,
      amount: amount(row, "qty"),
      icon: Receipt,
      tone: "text-accent",
    })),
    ...purchases.map((row) => ({
      key: `purchase-${row.id}`,
      kind: "Purchase",
      to: "/purchases" as const,
      party: row.supplier?.name,
      product: row.product?.name,
      date: row.created_at ?? row.purchase_date,
      amount: amount(row, "qty"),
      icon: ShoppingCart,
      tone: "text-primary",
    })),
    ...saleReturns.map((row) => ({
      key: `sale-return-${row.id}`,
      kind: "Sales return",
      to: "/sales-returns" as const,
      party: row.customer?.name,
      product: row.product?.name,
      date: row.created_at,
      amount: amount(row, "return_qty"),
      icon: Undo2,
      tone: "text-warning",
    })),
    ...purchaseReturns.map((row) => ({
      key: `purchase-return-${row.id}`,
      kind: "Purchase return",
      to: "/purchase-returns" as const,
      party: row.supplier?.name,
      product: row.product?.name,
      date: row.created_at,
      amount: amount(row, "return_qty"),
      icon: Undo2,
      tone: "text-muted-foreground",
    })),
  ]
    .sort(
      (a, b) =>
        dateKey(b.date).localeCompare(dateKey(a.date)) ||
        String(b.date).localeCompare(String(a.date)),
    )
    .slice(0, 8);

  const topProducts = new Map<number, { name: string; qty: number; value: number }>();
  for (const sale of sales) {
    const current = topProducts.get(sale.product_id) ?? {
      name: sale.product?.name ?? "Product",
      qty: 0,
      value: 0,
    };
    current.qty += Number(sale.qty);
    current.value += amount(sale, "qty");
    topProducts.set(sale.product_id, current);
  }
  const bestSellers = [...topProducts.values()].sort((a, b) => b.value - a.value).slice(0, 5);
  const thisMonthSales = sales.filter(
    (row) => dateKey(row.sale_date ?? row.created_at) >= `${currentMonth}-01`,
  );
  const thisMonthPurchases = purchases.filter(
    (row) => dateKey(row.purchase_date ?? row.created_at) >= `${currentMonth}-01`,
  );
  const thisMonthSaleReturns = saleReturns.filter(
    (row) => dateKey(row.created_at) >= `${currentMonth}-01`,
  );

  return {
    rawQty: lots.reduce((total, lot) => total + Number(lot.available_qty), 0),
    rawLots: lots.filter((lot) => Number(lot.available_qty) > 0).length,
    finishedQty: batches.reduce((total, batch) => total + Number(batch.available_qty), 0),
    openBatches: batches.filter((batch) => Number(batch.available_qty) > 0).length,
    monthSales: thisMonthSales.reduce((total, row) => total + amount(row, "qty"), 0),
    monthPurchases: thisMonthPurchases.reduce((total, row) => total + amount(row, "qty"), 0),
    monthReturns: thisMonthSaleReturns.reduce((total, row) => total + amount(row, "return_qty"), 0),
    monthSalesCount: thisMonthSales.length,
    chart: months,
    expiring,
    activity,
    bestSellers,
  };
}

function Dashboard() {
  const d = useQuery({ queryKey: ["dashboard"], queryFn: load });
  const me = useMe();
  const data = d.data;
  const canManage = !!me.data?.canManage;
  const canViewPath = (path: string) => !!me.data && canAccessPath(me.data.roles, path);
  const firstName = me.data?.user.name.trim().split(/\s+/)[0];
  const greeting =
    new Date().getHours() < 12
      ? "Good morning"
      : new Date().getHours() < 18
        ? "Good afternoon"
        : "Good evening";
  const dateLabel = new Date().toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const actions = [
    ...(me.data?.canManage
      ? [
          { label: "New purchase", to: "/purchases" as const, icon: ShoppingCart },
          { label: "Record sale", to: "/sales" as const, icon: Receipt },
          { label: "Scan stock", to: "/scan" as const, icon: Barcode },
        ]
      : []),
    ...(canViewPath("/production")
      ? [{ label: "Production", to: "/production" as const, icon: Factory }]
      : []),
    { label: "Reports", to: "/reports" as const, icon: FileSpreadsheet },
  ];
  return (
    <>
      <PageHeader
        title="Dashboard"
        description="A clear view of stock, performance and the latest movement."
        actions={
          <div className="flex items-center gap-2 rounded-full border bg-card px-3 py-2 text-xs text-muted-foreground">
            <CalendarDays className="size-4 text-primary" />
            {dateLabel}
          </div>
        }
      />
      {d.error && (
        <Panel className="mb-4 p-4 text-sm text-destructive">{(d.error as Error).message}</Panel>
      )}

      <Panel className="relative mb-5 overflow-hidden border-0 bg-sidebar text-sidebar-foreground shadow-lg">
        <div className="absolute -right-20 -top-32 size-80 rounded-full bg-sidebar-primary/15 blur-3xl" />
        <div className="relative grid gap-6 p-6 sm:p-8 lg:grid-cols-[1.4fr_0.8fr] lg:items-center">
          <div>
            <Badge className="border border-sidebar-primary/30 bg-sidebar-primary/10 text-sidebar-primary">
              <Boxes className="mr-1 size-3.5" /> OPERATIONS OVERVIEW
            </Badge>
            <h2 className="mt-4 max-w-2xl text-3xl font-semibold leading-tight text-sidebar-accent-foreground sm:text-4xl">
              {greeting}
              {firstName ? `, ${firstName}` : ""}. Keep every move in view.
            </h2>
            <p className="mt-3 max-w-xl text-sm leading-6 text-sidebar-foreground/75 sm:text-base">
              Follow materials from supplier lots through production batches to customer sales —
              with returns and stock updates in one place.
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              {actions.slice(0, 3).map((action) => (
                <Button key={action.to} asChild variant="accent">
                  <Link to={action.to}>
                    <action.icon className="size-4" /> {action.label}
                  </Link>
                </Button>
              ))}
              <Button
                asChild
                variant="outline"
                className="border-sidebar-border bg-sidebar-accent/70 text-sidebar-accent-foreground hover:bg-sidebar-accent"
              >
                <Link to="/reports">
                  View reports <ArrowRight className="size-4" />
                </Link>
              </Button>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
            <Link
              to="/reports"
              aria-label="View sales reports"
              className="rounded-xl border border-sidebar-border bg-sidebar-accent/70 p-4 transition-colors hover:bg-sidebar-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-primary"
            >
              <div className="flex items-center justify-between text-xs uppercase tracking-wider text-sidebar-foreground/65">
                Month-to-date sales
                <Receipt className="size-4 text-sidebar-primary" />
              </div>
              <div className="num mt-2 text-3xl font-semibold text-sidebar-accent-foreground">
                {data ? `₹${money(data.monthSales)}` : "—"}
              </div>
              <div className="mt-1 text-xs text-sidebar-foreground/60">
                {data ? `${data.monthSalesCount} recorded sales` : "Loading sales"}
              </div>
            </Link>
            <Link
              to="/reports"
              aria-label="View returns reports"
              className="rounded-xl border border-sidebar-border bg-sidebar-accent/70 p-4 transition-colors hover:bg-sidebar-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-primary"
            >
              <div className="flex items-center justify-between text-xs uppercase tracking-wider text-sidebar-foreground/65">
                Customer returns this month
                <Undo2 className="size-4 text-sidebar-primary" />
              </div>
              <div className="num mt-2 text-3xl font-semibold text-sidebar-accent-foreground">
                {data ? `₹${money(data.monthReturns)}` : "—"}
              </div>
              <div className="mt-1 text-xs text-sidebar-foreground/60">
                Credit value of returned finished goods
              </div>
            </Link>
          </div>
        </div>
      </Panel>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          {
            label: "Raw material available",
            value: data ? qty(data.rawQty) : "—",
            note: `${data?.rawLots ?? "—"} open lots`,
            icon: Package,
            tone: "text-primary",
            bg: "bg-primary/10",
            to: canViewPath("/warehouse") ? ("/warehouse" as const) : ("/reports" as const),
          },
          {
            label: "Finished goods available",
            value: data ? qty(data.finishedQty) : "—",
            note: `${data?.openBatches ?? "—"} open batches`,
            icon: Boxes,
            tone: "text-success",
            bg: "bg-success/10",
            to: canViewPath("/production") ? ("/production" as const) : ("/reports" as const),
          },
          {
            label: "Purchase value this month",
            value: data ? `₹${money(data.monthPurchases)}` : "—",
            note: "Based on recorded quantities and rates",
            icon: ShoppingCart,
            tone: "text-accent",
            bg: "bg-accent/15",
            to: canViewPath("/purchases") ? ("/purchases" as const) : ("/reports" as const),
          },
          {
            label: "Expiry alerts",
            value: data ? data.expiring.length : "—",
            note: "Expired or expiring within 30 days",
            icon: Undo2,
            tone: data?.expiring.length ? "text-destructive" : "text-success",
            bg: data?.expiring.length ? "bg-destructive/10" : "bg-success/10",
            to: canViewPath("/purchases") ? ("/purchases" as const) : ("/reports" as const),
          },
        ].map((stat) => (
          <Link
            key={stat.label}
            to={stat.to}
            className="block rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Panel className="flex min-w-0 items-start gap-3 p-4 transition-shadow hover:shadow-md">
              <div
                className={`grid size-10 shrink-0 place-items-center rounded-lg ${stat.bg} ${stat.tone}`}
              >
                <stat.icon className="size-5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-medium text-muted-foreground">{stat.label}</div>
                <div className="num mt-1 truncate text-2xl font-semibold">{stat.value}</div>
                <div className="mt-1 truncate text-xs text-muted-foreground">{stat.note}</div>
              </div>
            </Panel>
          </Link>
        ))}
      </div>

      <section className="mt-6">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            Quick actions
          </h2>
          <span className="text-xs text-muted-foreground">Jump into your workflow</span>
        </div>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {actions.map((action) => (
            <Link
              key={action.to}
              to={action.to}
              className="group flex items-center gap-3 rounded-xl border bg-card p-3 transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-panel"
            >
              <span className="grid size-9 place-items-center rounded-lg bg-muted text-foreground transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                <action.icon className="size-4" />
              </span>
              <span className="flex-1 text-sm font-medium">{action.label}</span>
              <ArrowRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-1" />
            </Link>
          ))}
        </div>
      </section>

      <div className="mt-6 grid gap-4 xl:grid-cols-[1.55fr_1fr]">
        <Panel className="min-w-0 overflow-hidden">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b p-4">
            <div>
              <Link to="/reports" className="font-semibold hover:text-primary hover:underline">
                Purchase & sales trend
              </Link>
              <p className="mt-1 text-xs text-muted-foreground">
                Monthly value over the last six months
              </p>
            </div>
            <Badge variant="outline">₹ INR</Badge>
          </div>
          <div className="h-72 p-3 pt-5">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={data?.chart ?? []}
                margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="salesFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--chart-1)" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="var(--chart-1)" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="purchasesFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--chart-2)" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="var(--chart-2)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis
                  width={58}
                  tick={{ fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(value: number) =>
                    value >= 1000 ? `₹${Math.round(value / 1000)}k` : `₹${value}`
                  }
                />
                <Tooltip
                  formatter={(value) => [`₹${money(Number(value))}`]}
                  contentStyle={{
                    borderRadius: 12,
                    borderColor: "var(--border)",
                    background: "var(--card)",
                  }}
                />
                <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
                <Area
                  type="monotone"
                  dataKey="sales"
                  name="Sales"
                  stroke="var(--chart-1)"
                  strokeWidth={2.5}
                  fill="url(#salesFill)"
                />
                <Area
                  type="monotone"
                  dataKey="purchases"
                  name="Purchases"
                  stroke="var(--chart-2)"
                  strokeWidth={2}
                  fill="url(#purchasesFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel className="overflow-hidden">
          <div className="flex items-center justify-between border-b p-4">
            <div>
              <h2 className="font-semibold">Stock snapshot</h2>
              <p className="mt-1 text-xs text-muted-foreground">Current available stock by stage</p>
            </div>
            <Boxes className="size-5 text-muted-foreground" />
          </div>
          <div className="space-y-3 p-4">
            <Link
              to={canViewPath("/warehouse") ? "/warehouse" : "/reports"}
              className="block rounded-xl bg-muted/60 p-4 transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <div className="flex items-center gap-2 text-sm font-medium">
                <Package className="size-4 text-primary" /> Raw materials
              </div>
              <div className="num mt-3 text-3xl font-semibold">{data ? qty(data.rawQty) : "—"}</div>
              <div className="mt-1 text-xs text-muted-foreground">
                {data?.rawLots ?? "—"} lots with stock available
              </div>
            </Link>
            <Link
              to={canViewPath("/production") ? "/production" : "/reports"}
              className="block rounded-xl bg-muted/60 p-4 transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <div className="flex items-center gap-2 text-sm font-medium">
                <Factory className="size-4 text-success" /> Finished goods
              </div>
              <div className="num mt-3 text-3xl font-semibold">
                {data ? qty(data.finishedQty) : "—"}
              </div>
              <div className="mt-1 text-xs text-muted-foreground">
                {data?.openBatches ?? "—"} batches with stock available
              </div>
            </Link>
            <Link
              to="/reports"
              className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm font-medium transition-colors hover:bg-muted"
            >
              Open detailed stock report <ArrowRight className="size-4" />
            </Link>
          </div>
        </Panel>
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Panel className="overflow-hidden">
          <div className="flex items-center justify-between border-b p-4">
            <div>
              <h2 className="font-semibold">Expiry watch</h2>
              <p className="mt-1 text-xs text-muted-foreground">Lots that need attention soon</p>
            </div>
            <Link
              to={canViewPath("/purchases") ? "/purchases" : "/reports"}
              className="text-xs font-medium text-primary hover:underline"
            >
              View purchases
            </Link>
          </div>
          {d.isLoading ? (
            <p className="p-6 text-center text-sm text-muted-foreground">Checking expiry dates…</p>
          ) : !data?.expiring.length ? (
            <div className="p-8 text-center">
              <Package className="mx-auto size-8 text-success" />
              <p className="mt-2 text-sm font-medium">All clear</p>
              <p className="mt-1 text-xs text-muted-foreground">
                No available lots are expired or expiring in the next 30 days.
              </p>
            </div>
          ) : (
            <ul className="divide-y">
              {data.expiring.slice(0, 5).map((lot) => (
                <li key={lot.purchase_id}>
                  <Link
                    to={canViewPath("/purchases") ? "/purchases" : "/reports"}
                    className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                  >
                    <span
                      className={`grid size-9 shrink-0 place-items-center rounded-lg ${lot.days < 0 ? "bg-destructive/10 text-destructive" : "bg-warning/20 text-warning"}`}
                    >
                      <Undo2 className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">
                        {lot.batch_no ?? "No lot number"}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {qty(lot.available_qty)} {lot.unit ?? ""} available
                      </span>
                    </span>
                    <Badge variant={lot.days < 0 ? "destructive" : "outline"}>
                      {lot.days < 0
                        ? `${Math.abs(lot.days)}d overdue`
                        : lot.days === 0
                          ? "Today"
                          : `${lot.days}d left`}
                    </Badge>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel className="overflow-hidden">
          <div className="flex items-center justify-between border-b p-4">
            <div>
              <h2 className="font-semibold">Recent activity</h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Latest purchases, sales and returns
              </p>
            </div>
            <Link to="/reports" className="text-xs font-medium text-primary hover:underline">
              All reports
            </Link>
          </div>
          {d.isLoading ? (
            <p className="p-6 text-center text-sm text-muted-foreground">
              Loading recent activity…
            </p>
          ) : !data?.activity.length ? (
            <p className="p-8 text-center text-sm text-muted-foreground">
              No inventory activity recorded yet.
            </p>
          ) : (
            <ul className="divide-y">
              {data.activity.slice(0, 6).map((item) => (
                <li key={item.key}>
                  <Link
                    to={canViewPath(item.to) ? item.to : "/reports"}
                    className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                  >
                    <span
                      className={`grid size-9 shrink-0 place-items-center rounded-lg bg-muted ${item.tone}`}
                    >
                      <item.icon className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">
                        {item.party || item.kind}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {item.kind} · {item.product || "Inventory"}
                      </span>
                    </span>
                    <span className="text-right">
                      <span className="num block text-sm font-medium">₹{money(item.amount)}</span>
                      <span className="text-[11px] text-muted-foreground">
                        {item.date
                          ? new Date(item.date).toLocaleDateString("en-IN", {
                              day: "2-digit",
                              month: "short",
                            })
                          : ""}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}
