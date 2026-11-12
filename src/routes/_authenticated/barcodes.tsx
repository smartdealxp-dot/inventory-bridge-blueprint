import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Printer, Search } from "lucide-react";
import { PageHeader, Panel } from "@/components/app-shell";
import { BarcodeSvg } from "@/components/barcode-svg";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { rowsOf } from "@/lib/db";
import { money } from "@/lib/stock";
import { pageHead } from "@/lib/meta";

export const Route = createFileRoute("/_authenticated/barcodes")({
  head: () => pageHead("Barcode labels", "Generate and print barcode labels for products."),
  component: BarcodesPage,
});

function BarcodesPage() {
  const products = useQuery({
    queryKey: ["products", "barcodes"],
    queryFn: () => rowsOf("products", "id,name,barcode,price,unit,status", (q) => q.order("name")),
  });
  const [search, setSearch] = useState("");
  const [counts, setCounts] = useState<Record<number, number>>({});
  const [showPrice, setShowPrice] = useState(true);
  const [cols, setCols] = useState("4");

  const list = useMemo(() => {
    const s = search.trim().toLowerCase();
    return (products.data ?? []).filter((p) => !s || `${p.name} ${p.barcode}`.toLowerCase().includes(s));
  }, [products.data, search]);

  const labels = (products.data ?? []).flatMap((p) => Array.from({ length: counts[p.id] ?? 0 }, (_, i) => ({ p, k: `${p.id}-${i}` })));
  const setCount = (id: number, n: number) => setCounts((c) => ({ ...c, [id]: Math.max(0, Math.min(500, n || 0)) }));

  return (
    <>
      <PageHeader
        title="Barcode labels"
        description="Every product gets a barcode automatically. Pick how many labels you need and print."
        actions={
          <Button variant="accent" disabled={!labels.length} onClick={() => window.print()}>
            <Printer className="size-4" /> Print {labels.length || ""} labels
          </Button>
        }
      />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <Panel>
          <div className="flex flex-wrap items-center gap-3 border-b p-3">
            <div className="relative w-full max-w-xs">
              <Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
              <Input className="pl-8" placeholder="Search product or barcode…" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
          </div>
          <div className="max-h-[60vh] overflow-y-auto">
            {list.map((p) => (
              <div key={p.id} className="flex items-center gap-3 border-b px-3 py-2 last:border-0">
                <Checkbox
                  checked={(counts[p.id] ?? 0) > 0}
                  onCheckedChange={(c) => setCount(p.id, c ? 1 : 0)}
                  aria-label={`Select ${p.name}`}
                />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">{p.name}</div>
                  <div className="num text-xs text-muted-foreground">{p.barcode}</div>
                </div>
                <Input
                  type="number"
                  min="0"
                  className="w-20"
                  aria-label={`Labels for ${p.name}`}
                  value={counts[p.id] ?? 0}
                  onChange={(e) => setCount(p.id, Number(e.target.value))}
                />
              </div>
            ))}
            {!list.length && <p className="p-6 text-center text-sm text-muted-foreground">No products found.</p>}
          </div>
        </Panel>
        <div className="space-y-3">
          <Panel className="no-print flex flex-wrap items-center gap-4 p-3">
            <div className="flex items-center gap-2">
              <Switch id="price" checked={showPrice} onCheckedChange={setShowPrice} />
              <Label htmlFor="price">Show price</Label>
            </div>
            <div className="flex items-center gap-2">
              <Label htmlFor="cols">Labels per row</Label>
              <Input id="cols" type="number" min="1" max="6" className="w-16" value={cols} onChange={(e) => setCols(e.target.value)} />
            </div>
          </Panel>
          <Panel className="print-area p-3">
            {!labels.length ? (
              <p className="p-6 text-center text-sm text-muted-foreground">Select products on the left to preview labels.</p>
            ) : (
              <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${Math.max(1, Math.min(6, Number(cols) || 4))}, minmax(0, 1fr))` }}>
                {labels.map(({ p, k }) => (
                  <div key={k} className="flex break-inside-avoid flex-col items-center rounded border border-dashed p-1 text-center">
                    <div className="w-full truncate text-[11px] font-semibold">{p.name}</div>
                    <BarcodeSvg value={p.barcode} height={40} width={1.4} fontSize={11} className="max-w-full" />
                    {showPrice && <div className="num text-[11px]">₹ {money(p.price)}</div>}
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}
