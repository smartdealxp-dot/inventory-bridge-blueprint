import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Printer, Search, Trash2 } from "lucide-react";
import { PageHeader, Panel } from "@/components/app-shell";
import { BarcodeSvg } from "@/components/barcode-svg";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { rowsOf } from "@/lib/db";
import { money, packWeightLabel, quantityUnitLabel } from "@/lib/stock";
import { pageHead } from "@/lib/meta";
import { ScanBox } from "@/components/scan-box";
import { LabelProductDialog } from "@/components/label-product-dialog";
import { useMe } from "@/hooks/use-me";
import { labelCount } from "@/lib/transaction-rules";
import { toast } from "sonner";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export const Route = createFileRoute("/_authenticated/barcodes")({
  head: () => pageHead("Barcode labels", "Generate and print barcode labels for products."),
  component: BarcodesPage,
});

function BarcodesPage() {
  const me = useMe();
  const products = useQuery({
    queryKey: ["products", "barcodes"],
    queryFn: () =>
      rowsOf("products", "id,name,barcode,price,unit,quantity_unit,qty,status", (q) =>
        q.order("name"),
      ),
  });
  const [search, setSearch] = useState("");
  const [counts, setCounts] = useState<Record<number, number>>({});
  const [showPrice, setShowPrice] = useState(true);
  const [cols, setCols] = useState("4");
  const [bulkCount, setBulkCount] = useState("1");
  const [showName, setShowName] = useState(true);
  const [showUnit, setShowUnit] = useState(false);
  const [filter, setFilter] = useState("all");
  const [size, setSize] = useState("standard");

  const list = useMemo(() => {
    const s = search.trim().toLowerCase();
    return (products.data ?? []).filter(
      (p) =>
        (!s || `${p.name} ${p.barcode}`.toLowerCase().includes(s)) &&
        (filter !== "active" || p.status) &&
        (filter !== "selected" || (counts[p.id] ?? 0) > 0),
    );
  }, [products.data, search, filter, counts]);

  const labels = (products.data ?? []).flatMap((p) =>
    Array.from({ length: counts[p.id] ?? 0 }, (_, i) => ({ p, k: `${p.id}-${i}` })),
  );
  const setCount = (id: number, n: number) => setCounts((c) => ({ ...c, [id]: labelCount(n) }));

  return (
    <>
      <PageHeader
        title="Barcode labels"
        description="Every product gets a barcode automatically. Pick how many labels you need and print."
        actions={
          <div className="flex flex-wrap gap-2">
            {me.data?.canManage && <LabelProductDialog onAdded={(id) => setCount(id, 1)} />}
            <Button variant="accent" disabled={!labels.length} onClick={() => window.print()}>
              <Printer className="size-4" /> Print {labels.length || ""} labels
            </Button>
          </div>
        }
      />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <Panel>
          <div className="border-b p-3">
            <ScanBox
              busy={products.isLoading}
              onScan={(code) => {
                const product = products.data?.find((p) => p.barcode === code);
                if (!product) {
                  toast.error("Barcode not found. Add a product first.");
                  return;
                }
                setCounts((c) => ({ ...c, [product.id]: labelCount((c[product.id] ?? 0) + 1) }));
                toast.success(`${product.name} label added`);
              }}
            />
          </div>
          <div className="flex flex-wrap items-center gap-3 border-b p-3">
            <div className="relative w-full max-w-xs">
              <Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
              <Input
                className="pl-8"
                placeholder="Search product or barcode…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <Select value={filter} onValueChange={setFilter}>
              <SelectTrigger aria-label="Product filter" className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All products</SelectItem>
                <SelectItem value="active">Active products</SelectItem>
                <SelectItem value="selected">Selected products</SelectItem>
              </SelectContent>
            </Select>
            <Input
              type="number"
              min="0"
              max="500"
              aria-label="Bulk label count"
              className="w-20"
              value={bulkCount}
              onChange={(e) => setBulkCount(e.target.value)}
            />
            <Button
              size="sm"
              variant="outline"
              disabled={!list.length}
              onClick={() =>
                setCounts((c) => ({
                  ...c,
                  ...Object.fromEntries(list.map((p) => [p.id, labelCount(bulkCount)])),
                }))
              }
            >
              Select visible
            </Button>
            <Button
              size="icon"
              variant="ghost"
              aria-label="Clear labels"
              disabled={!labels.length}
              onClick={() => setCounts({})}
            >
              <Trash2 className="size-4" />
            </Button>
          </div>
          <div className="max-h-[60vh] overflow-y-auto">
            {products.isLoading && (
              <p className="p-6 text-center text-sm text-muted-foreground">Loading products…</p>
            )}
            {products.error && (
              <p role="alert" className="p-6 text-sm text-destructive">
                {(products.error as Error).message}
              </p>
            )}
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
                  max="500"
                  step="1"
                  className="w-20"
                  aria-label={`Labels for ${p.name}`}
                  value={counts[p.id] ?? 0}
                  onChange={(e) => setCount(p.id, Number(e.target.value))}
                />
              </div>
            ))}
            {!list.length && (
              <p className="p-6 text-center text-sm text-muted-foreground">No products found.</p>
            )}
          </div>
        </Panel>
        <div className="space-y-3">
          <Panel className="no-print flex flex-wrap items-center gap-4 p-3">
            <div className="flex items-center gap-2">
              <Switch id="price" checked={showPrice} onCheckedChange={setShowPrice} />
              <Label htmlFor="price">Show price</Label>
            </div>
            <div className="flex items-center gap-2">
              <Switch id="label-name" checked={showName} onCheckedChange={setShowName} />
              <Label htmlFor="label-name">Product name</Label>
            </div>
            <div className="flex items-center gap-2">
              <Switch id="label-unit" checked={showUnit} onCheckedChange={setShowUnit} />
              <Label htmlFor="label-unit">Unit</Label>
            </div>
            <Select value={size} onValueChange={setSize}>
              <SelectTrigger aria-label="Label size" className="w-32">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="compact">Compact</SelectItem>
                <SelectItem value="standard">Standard</SelectItem>
                <SelectItem value="large">Large</SelectItem>
              </SelectContent>
            </Select>
            <div className="flex items-center gap-2">
              <Label htmlFor="cols">Labels per row</Label>
              <Input
                id="cols"
                type="number"
                min="1"
                max="6"
                className="w-16"
                value={cols}
                onChange={(e) => setCols(e.target.value)}
              />
            </div>
          </Panel>
          <Panel className="print-area p-3">
            {!labels.length ? (
              <p className="p-6 text-center text-sm text-muted-foreground">
                Select products on the left to preview labels.
              </p>
            ) : (
              <div
                className="grid gap-2"
                style={{
                  gridTemplateColumns: `repeat(${Math.max(1, Math.min(6, Number(cols) || 4))}, minmax(0, 1fr))`,
                }}
              >
                {labels.map(({ p, k }) => (
                  <div
                    key={k}
                    className="flex break-inside-avoid flex-col items-center rounded border border-dashed p-1 text-center"
                  >
                    {showName && (
                      <div className="w-full break-words text-[11px] font-semibold">{p.name}</div>
                    )}
                    <BarcodeSvg
                      value={p.barcode}
                      height={size === "compact" ? 28 : size === "large" ? 60 : 40}
                      width={1.4}
                      fontSize={11}
                      className="max-w-full"
                    />
                    {showUnit && (
                      <div className="text-[11px] text-muted-foreground">
                        {quantityUnitLabel(p.quantity_unit)}
                        {packWeightLabel(1, p.qty, p.unit)
                          ? ` · ${packWeightLabel(1, p.qty, p.unit)}`
                          : ""}
                      </div>
                    )}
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
