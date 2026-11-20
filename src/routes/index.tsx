import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowDown,
  ArrowRight,
  Barcode,
  Boxes,
  Check,
  FileSpreadsheet,
  Factory,
  Package,
  RotateCcw,
  ShoppingCart,
} from "lucide-react";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Stockline — Inventory, production & sales tracking" },
      {
        name: "description",
        content:
          "Track raw material lots, production batches, sales and returns with live stock reports.",
      },
      { property: "og:title", content: "Stockline — Inventory, production & sales tracking" },
      {
        property: "og:description",
        content:
          "Track raw material lots, production batches, sales and returns with live stock reports.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const stages = [
  { number: "01", label: "Purchase", detail: "Track supplier lots", icon: ShoppingCart },
  { number: "02", label: "Production", detail: "Consume by batch", icon: Factory },
  { number: "03", label: "Sales & returns", detail: "Close the loop", icon: RotateCcw },
];

const features = [
  {
    icon: Package,
    title: "Know what is on hand",
    description:
      "Follow raw material by lot and finished goods by batch, with stock balances updated as work moves.",
    tone: "bg-primary/10 text-primary",
  },
  {
    icon: Barcode,
    title: "Move faster with barcodes",
    description:
      "Use a handheld scanner or phone camera to identify products while recording purchases and sales.",
    tone: "bg-accent/15 text-accent-foreground",
  },
  {
    icon: FileSpreadsheet,
    title: "Make returns & reports useful",
    description:
      "Link returns to the original movement, review trends, filter reports and export them for Excel.",
    tone: "bg-success/10 text-success",
  },
];

function Index() {
  return (
    <main className="min-h-screen overflow-hidden bg-background">
      <header className="mx-auto flex max-w-7xl items-center justify-between px-4 py-5 sm:px-6 lg:px-8">
        <Link to="/" className="flex items-center gap-2.5" aria-label="Stockline home">
          <span className="grid size-10 place-items-center rounded-xl bg-sidebar-primary text-sidebar-primary-foreground shadow-sm">
            <Boxes className="size-5" />
          </span>
          <span>
            <span className="block text-sm font-bold tracking-[0.12em] text-foreground">
              STOCKLINE
            </span>
            <span className="block text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
              Inventory control
            </span>
          </span>
        </Link>
        <nav className="hidden items-center gap-7 md:flex">
          <a
            href="#workflow"
            className="text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            Workflow
          </a>
          <a
            href="#features"
            className="text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            Features
          </a>
        </nav>
        <Button asChild variant="outline" className="rounded-full px-5">
          <Link to="/auth">
            Sign in <ArrowRight className="size-4" />
          </Link>
        </Button>
      </header>

      <section className="mx-auto max-w-7xl px-4 pb-14 pt-2 sm:px-6 lg:px-8 lg:pb-20">
        <div className="relative isolate overflow-hidden rounded-[2rem] bg-sidebar text-sidebar-foreground shadow-2xl">
          <div className="absolute -right-32 -top-32 -z-10 size-[30rem] rounded-full bg-sidebar-primary/15 blur-3xl" />
          <div className="absolute -bottom-40 left-1/3 -z-10 size-96 rounded-full bg-chart-2/10 blur-3xl" />
          <div className="grid gap-10 px-6 py-10 sm:px-10 sm:py-14 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:gap-14 lg:px-14 lg:py-16">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-sidebar-primary/30 bg-sidebar-primary/10 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-sidebar-primary">
                <span className="size-1.5 rounded-full bg-sidebar-primary" />
                Inventory, production & sales
              </div>
              <h1 className="mt-6 max-w-2xl text-4xl font-semibold leading-[1.08] tracking-tight text-sidebar-accent-foreground sm:text-5xl lg:text-6xl">
                From first lot to final sale,{" "}
                <span className="text-sidebar-primary">stay in control.</span>
              </h1>
              <p className="mt-5 max-w-xl text-base leading-7 text-sidebar-foreground/75 sm:text-lg">
                Connect purchasing, production, sales and returns with stock records that follow
                every movement.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Button asChild variant="accent" size="lg" className="rounded-full px-6">
                  <Link to="/auth">
                    Open your workspace <ArrowRight className="size-4" />
                  </Link>
                </Button>
                <a
                  href="#workflow"
                  className="inline-flex h-11 items-center gap-2 rounded-full px-4 text-sm font-medium text-sidebar-accent-foreground transition-colors hover:bg-sidebar-accent"
                >
                  See how it works <ArrowDown className="size-4" />
                </a>
              </div>
              <div className="mt-9 flex flex-wrap gap-x-5 gap-y-2 text-xs text-sidebar-foreground/70">
                {["Lot-level stock", "Barcode scanning", "Excel-ready reports"].map((item) => (
                  <span key={item} className="inline-flex items-center gap-1.5">
                    <Check className="size-3.5 text-sidebar-primary" /> {item}
                  </span>
                ))}
              </div>
            </div>

            <div className="mx-auto w-full max-w-lg">
              <div className="rounded-2xl border border-sidebar-border bg-sidebar-accent/75 p-4 shadow-xl backdrop-blur sm:p-5">
                <div className="flex items-start justify-between gap-4 border-b border-sidebar-border pb-4">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-sidebar-foreground/55">
                      One connected flow
                    </p>
                    <h2 className="mt-1 text-lg font-semibold text-sidebar-accent-foreground">
                      Your stock, step by step
                    </h2>
                  </div>
                  <span className="grid size-10 place-items-center rounded-xl bg-sidebar-primary/15 text-sidebar-primary">
                    <Boxes className="size-5" />
                  </span>
                </div>
                <div className="mt-4 space-y-3">
                  {stages.map((stage) => (
                    <div
                      key={stage.number}
                      className="flex items-center gap-3 rounded-xl border border-sidebar-border/80 bg-sidebar/60 p-3.5"
                    >
                      <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-sidebar-primary/10 text-sidebar-primary">
                        <stage.icon className="size-5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold text-sidebar-accent-foreground">
                          {stage.label}
                        </div>
                        <div className="mt-0.5 text-xs text-sidebar-foreground/60">
                          {stage.detail}
                        </div>
                      </div>
                      <span className="num text-xs text-sidebar-foreground/40">{stage.number}</span>
                    </div>
                  ))}
                </div>
                <div className="mt-4 flex items-center gap-2 rounded-lg bg-sidebar-primary/10 px-3 py-2.5 text-xs text-sidebar-foreground/75">
                  <Check className="size-4 shrink-0 text-sidebar-primary" />
                  Purchases, production, sales and returns stay connected.
                </div>
              </div>
              <div className="mt-3 flex items-center justify-center gap-2 text-[10px] font-medium uppercase tracking-[0.2em] text-sidebar-foreground/45">
                <span>Receive</span>
                <span className="size-1 rounded-full bg-sidebar-primary" />
                <span>Make</span>
                <span className="size-1 rounded-full bg-sidebar-primary" />
                <span>Deliver</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section
        id="workflow"
        className="mx-auto max-w-7xl scroll-mt-8 px-4 py-10 sm:px-6 lg:px-8 lg:py-14"
      >
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">
            A simpler operating rhythm
          </p>
          <h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
            One workflow. Fewer blind spots.
          </h2>
          <p className="mt-3 text-sm leading-6 text-muted-foreground sm:text-base">
            Keep the records that matter connected, from incoming materials to outgoing orders.
          </p>
        </div>
        <div className="mt-9 grid gap-4 md:grid-cols-3">
          {stages.map((stage) => (
            <div
              key={stage.number}
              className="group relative overflow-hidden rounded-2xl border bg-card p-5 shadow-panel transition-all hover:-translate-y-1 hover:shadow-lg"
            >
              <div className="flex items-center justify-between">
                <span className="grid size-11 place-items-center rounded-xl bg-muted text-foreground group-hover:bg-primary group-hover:text-primary-foreground">
                  <stage.icon className="size-5" />
                </span>
                <span className="num text-xs font-medium text-muted-foreground">
                  {stage.number}
                </span>
              </div>
              <h3 className="mt-5 text-lg font-semibold">{stage.label}</h3>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                {stage.number === "01" &&
                  "Capture supplier, invoice, quantity and lot details, including expiry dates and purchase returns."}
                {stage.number === "02" &&
                  "Record production against material lots and keep finished batches traceable."}
                {stage.number === "03" &&
                  "Record sales by batch, handle customer returns and review the stock impact."}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section
        id="features"
        className="mx-auto max-w-7xl scroll-mt-8 px-4 py-10 sm:px-6 lg:px-8 lg:py-14"
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">
              Built for daily work
            </p>
            <h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
              Useful details, right where you need them.
            </h2>
          </div>
          <Link
            to="/auth"
            className="inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline"
          >
            Go to sign in <ArrowRight className="size-4" />
          </Link>
        </div>
        <div className="mt-7 grid gap-4 md:grid-cols-3">
          {features.map((feature) => (
            <div key={feature.title} className="rounded-2xl border bg-card p-5 shadow-panel">
              <span className={`grid size-11 place-items-center rounded-xl ${feature.tone}`}>
                <feature.icon className="size-5" />
              </span>
              <h3 className="mt-4 font-semibold">{feature.title}</h3>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">{feature.description}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 pb-12 pt-6 sm:px-6 lg:px-8 lg:pb-16">
        <div className="flex flex-col gap-5 rounded-2xl border bg-muted/50 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
          <div>
            <h2 className="text-xl font-semibold">Ready to get a clearer picture?</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Sign in to your Stockline workspace and pick up where your team left off.
            </p>
          </div>
          <Button asChild variant="accent" size="lg" className="shrink-0 rounded-full px-6">
            <Link to="/auth">
              Sign in to Stockline <ArrowRight className="size-4" />
            </Link>
          </Button>
        </div>
      </section>

      <footer className="border-t">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-5 text-xs text-muted-foreground sm:px-6 lg:px-8">
          <span>© {new Date().getFullYear()} Stockline · Inventory control</span>
          <span>Purchases · Production · Sales · Returns</span>
        </div>
      </footer>
    </main>
  );
}
