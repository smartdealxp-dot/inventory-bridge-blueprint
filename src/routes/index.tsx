import { createFileRoute, Link } from "@tanstack/react-router";
import { Boxes, Factory, Receipt, ShoppingCart } from "lucide-react";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Stockline — Inventory, production & sales tracking" },
      {
        name: "description",
        content: "Track raw material lots, production batches, sales and returns with live stock reports.",
      },
      { property: "og:title", content: "Stockline — Inventory, production & sales tracking" },
      {
        property: "og:description",
        content: "Track raw material lots, production batches, sales and returns with live stock reports.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  return (
    <div className="min-h-screen bg-sidebar text-sidebar-foreground">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <div className="flex items-center gap-2">
          <div className="grid size-8 place-items-center rounded bg-sidebar-primary text-sidebar-primary-foreground">
            <Boxes className="size-4" />
          </div>
          <span className="font-bold tracking-wide text-sidebar-accent-foreground">STOCKLINE</span>
        </div>
        <Button asChild variant="accent">
          <Link to="/auth">Sign in</Link>
        </Button>
      </header>
      <section className="mx-auto max-w-6xl px-6 pb-24 pt-16">
        <p className="num text-xs uppercase tracking-[0.25em] text-sidebar-primary">Inventory control</p>
        <h1 className="mt-4 max-w-3xl text-5xl font-bold leading-[1.05] text-sidebar-accent-foreground md:text-6xl">
          Know exactly what's on the shelf, in the line, and out the door.
        </h1>
        <p className="mt-6 max-w-xl text-lg opacity-75">
          Record purchases by lot, consume them in production batches, sell finished goods and handle returns —
          with stock that updates itself.
        </p>
        <div className="mt-10 flex gap-3">
          <Button asChild variant="accent" size="lg">
            <Link to="/dashboard">Open dashboard</Link>
          </Button>
        </div>
        <div className="mt-20 grid gap-px overflow-hidden rounded-md border border-sidebar-border md:grid-cols-3">
          {[
            { icon: ShoppingCart, t: "Purchase lots", d: "Supplier, invoice, batch, expiry — and returns against each lot." },
            { icon: Factory, t: "Production", d: "Draw raw material from lots into finished batches with operator records." },
            { icon: Receipt, t: "Sales & reports", d: "Sell from batches, track returns, export stock and sales reports." },
          ].map((f) => (
            <div key={f.t} className="bg-sidebar-accent p-6">
              <f.icon className="size-5 text-sidebar-primary" />
              <h3 className="mt-3 font-semibold text-sidebar-accent-foreground">{f.t}</h3>
              <p className="mt-1 text-sm opacity-70">{f.d}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
