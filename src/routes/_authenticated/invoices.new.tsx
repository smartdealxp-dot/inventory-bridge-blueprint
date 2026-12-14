import { useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { PageHeader, Panel } from "@/components/app-shell";
import { ScanBox } from "@/components/scan-box";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useMe } from "@/hooks/use-me";
import { must, rowsOf, rpc } from "@/lib/db";
import { companyQuery } from "@/lib/company";
import { amountInWords, calcLine, calcTotals, taxModeFor, type InvoiceType } from "@/lib/billing";
import { addProductLine, blankLine, type InvoiceLine, type LineProduct } from "@/lib/invoice-lines";
import { GST_RATES, INDIAN_STATES } from "@/lib/states";
import { money, qty } from "@/lib/stock";
import { pageHead } from "@/lib/meta";
import { supabase } from "@/integrations/supabase/client";
import { syncTallyRecord } from "@/lib/tally-sync";

export const Route = createFileRoute("/_authenticated/invoices/new")({
  head: () =>
    pageHead("New invoice", "Create a GST or non-GST bill with party and billing details."),
  component: NewInvoicePage,
});

type Party = {
  customer_id: string;
  party_name: string;
  party_contact: string;
  party_email: string;
  party_gstin: string;
  party_state: string;
  party_address: string;
  shipping_address: string;
  place_of_supply: string;
};
const EMPTY_PARTY: Party = {
  customer_id: "",
  party_name: "",
  party_contact: "",
  party_email: "",
  party_gstin: "",
  party_state: "",
  party_address: "",
  shipping_address: "",
  place_of_supply: "",
};
type Product = LineProduct & { current_qty: number; status?: boolean };

const today = () => new Date().toLocaleDateString("en-CA");

function NewInvoicePage() {
  const me = useMe();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const company = useQuery(companyQuery);
  const customers = useQuery({
    queryKey: ["customers", "invoice"],
    queryFn: () => rowsOf("customers", "*", (q) => q.order("name")),
  });
  const products = useQuery({
    queryKey: ["products", "invoice"],
    queryFn: async () => {
      const [p, s] = await Promise.all([
        rowsOf(
          "products",
          "id,name,unit,quantity_unit,price,barcode,hsn_code,gst_rate,status",
          (q) => q.order("name"),
        ),
        rowsOf("product_stock", "product_id,current_qty"),
      ]);
      const stock = new Map(s.map((x) => [x.product_id, Number(x.current_qty)]));
      return p.map((x) => ({ ...x, current_qty: stock.get(x.id) ?? 0 })) as Product[];
    },
  });
  const stockOf = useMemo(
    () => new Map((products.data ?? []).map((p) => [p.id, p.current_qty])),
    [products.data],
  );

  const [type, setType] = useState<InvoiceType>("gst");
  const [date, setDate] = useState(today());
  const [party, setParty] = useState<Party>(EMPTY_PARTY);
  const [sameShip, setSameShip] = useState(true);
  const [saveParty, setSaveParty] = useState(true);
  const [lines, setLines] = useState<InvoiceLine[]>([blankLine()]);
  const [notes, setNotes] = useState("");
  const [reduceStock, setReduceStock] = useState(true);

  const sellerState = (company.data?.state as string | null) ?? "";
  const mode = taxModeFor(type, sellerState, party.place_of_supply || party.party_state);
  const totals = calcTotals(lines, mode);
  const setP = (patch: Partial<Party>) => setParty((x) => ({ ...x, ...patch }));
  const setLine = (k: string, patch: Partial<InvoiceLine>) =>
    setLines((ls) => ls.map((l) => (l.key === k ? { ...l, ...patch } : l)));

  function pickCustomer(id: string) {
    if (id === "new") return setParty(EMPTY_PARTY);
    const c = (customers.data ?? []).find((x) => String(x.id) === id);
    if (!c) return;
    setParty({
      customer_id: id,
      party_name: c.name ?? "",
      party_contact: c.contact ?? "",
      party_email: c.email ?? "",
      party_gstin: c.gstin ?? "",
      party_state: c.state ?? "",
      party_address: c.address ?? "",
      shipping_address: "",
      place_of_supply: c.state ?? "",
    });
  }

  function addProduct(p: Product) {
    setLines((ls) => addProductLine(ls, p));
    toast.success(`${p.name} added`);
  }

  async function onScan(code: string) {
    try {
      const found = must(
        await supabase.rpc("find_product_by_barcode", { _code: code }),
      ) as Product[];
      if (!found?.[0]) throw new Error(`No product has barcode ${code}`);
      addProduct(found[0]);
    } catch (e) {
      navigator.vibrate?.([60, 60, 60]);
      toast.error((e as Error).message);
    }
  }

  const save = useMutation({
    mutationFn: async () => {
      const filled = lines.filter((l) => l.description.trim());
      if (!party.party_name.trim()) throw new Error("Add the party name");
      if (!filled.length) throw new Error("Add at least one item");
      let customerId = party.customer_id;
      if (!customerId && saveParty) {
        const c = must(
          await supabase
            .from("customers")
            .insert({
              name: party.party_name.trim(),
              contact: party.party_contact.trim() || null,
              email: party.party_email.trim() || null,
              gstin: party.party_gstin.trim().toUpperCase() || null,
              state: party.party_state || null,
              address: party.party_address.trim() || null,
              status: true,
            })
            .select("id")
            .single(),
        );
        if (!c) throw new Error("Could not save the party");
        customerId = String(c.id);
      }
      const inv = {
        invoice_type: type,
        tax_mode: mode,
        invoice_date: date,
        customer_id: customerId,
        party_name: party.party_name.trim(),
        party_contact: party.party_contact.trim(),
        party_email: party.party_email.trim(),
        party_gstin: party.party_gstin.trim().toUpperCase(),
        party_state: party.party_state,
        party_address: party.party_address.trim(),
        shipping_address: sameShip ? party.party_address.trim() : party.shipping_address.trim(),
        place_of_supply: party.place_of_supply || party.party_state,
        notes: notes.trim(),
        reduce_stock: reduceStock,
      };
      const items = filled.map((l) => ({
        product_id: l.product_id ?? "",
        description: l.description.trim(),
        barcode: l.barcode,
        hsn_code: l.hsn_code.trim(),
        unit: l.unit.trim(),
        qty: l.qty,
        rate: l.rate,
        discount_pct: l.discount_pct,
        gst_rate: type === "gst" ? l.gst_rate : "0",
      }));
      return rpc<number>("create_invoice", { inv, items });
    },
    onSuccess: (id) => {
      toast.success("Invoice saved");
      ["invoices", "stock", "products", "customers", "dashboard"].forEach((k) =>
        qc.invalidateQueries({ queryKey: [k] }),
      );
      void syncTallyRecord("invoice", id).catch((error: unknown) => {
        const message = error instanceof Error ? error.message : "Unknown Tally sync error.";
        toast.error(`Invoice saved, but Tally sync failed: ${message}`);
      });
      navigate({ to: "/invoices/$id", params: { id: String(id) } });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (me.data && !me.data.canManage) {
    return (
      <Panel className="p-8 text-center text-sm text-muted-foreground">
        Only admins and store managers can create invoices.
      </Panel>
    );
  }

  const productOptions = (products.data ?? []).filter((p) => p.status !== false);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      <PageHeader
        title="New invoice"
        description="The invoice number is given automatically when you save."
        actions={
          <>
            <Button type="button" variant="outline" asChild>
              <Link to="/invoices">Cancel</Link>
            </Button>
            <Button type="submit" variant="accent" disabled={save.isPending}>
              {save.isPending ? "Saving…" : "Save invoice"}
            </Button>
          </>
        }
      />

      {company.isSuccess && !company.data?.name && (
        <Panel className="mb-4 border-warning/50 bg-warning/10 p-3 text-sm">
          Your business name, GSTIN and state are not filled yet.{" "}
          <Link to="/business" className="font-semibold underline">
            Add business details
          </Link>{" "}
          so they print on the invoice.
        </Panel>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-4">
          <Panel className="grid gap-4 p-4 sm:grid-cols-3">
            <div className="grid gap-1.5">
              <Label>Bill type</Label>
              <ToggleGroup
                type="single"
                variant="outline"
                value={type}
                onValueChange={(v) => v && setType(v as InvoiceType)}
                className="justify-start"
              >
                <ToggleGroupItem value="gst">GST</ToggleGroupItem>
                <ToggleGroupItem value="non_gst">Non-GST</ToggleGroupItem>
              </ToggleGroup>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="date">Invoice date</Label>
              <Input
                id="date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
              />
            </div>
            <div className="grid gap-1.5">
              <Label>Tax</Label>
              <div className="flex h-9 items-center rounded-md border bg-muted/50 px-3 text-sm">
                {mode === "none"
                  ? "No GST"
                  : mode === "inter"
                    ? "IGST (other state)"
                    : "CGST + SGST (same state)"}
              </div>
            </div>
          </Panel>

          <Panel className="p-4">
            <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                Party / billing details
              </h2>
              <div className="w-full max-w-xs">
                <Select value={party.customer_id || "new"} onValueChange={pickCustomer}>
                  <SelectTrigger aria-label="Choose party">
                    <SelectValue placeholder="Choose saved party" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="new">+ New party</SelectItem>
                    {(customers.data ?? []).map((c) => (
                      <SelectItem key={c.id} value={String(c.id)}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Party name" id="pname">
                <Input
                  id="pname"
                  required
                  value={party.party_name}
                  onChange={(e) => setP({ party_name: e.target.value })}
                />
              </Field>
              <Field label="GSTIN" id="pgstin">
                <Input
                  id="pgstin"
                  className="num uppercase"
                  maxLength={15}
                  value={party.party_gstin}
                  onChange={(e) => setP({ party_gstin: e.target.value })}
                />
              </Field>
              <Field label="Phone" id="pphone">
                <Input
                  id="pphone"
                  value={party.party_contact}
                  onChange={(e) => setP({ party_contact: e.target.value })}
                />
              </Field>
              <Field label="Email" id="pemail">
                <Input
                  id="pemail"
                  type="email"
                  value={party.party_email}
                  onChange={(e) => setP({ party_email: e.target.value })}
                />
              </Field>
              <Field label="Party state" id="pstate">
                <StateSelect
                  value={party.party_state}
                  onChange={(v) => setP({ party_state: v, place_of_supply: v })}
                />
              </Field>
              <Field label="Place of supply" id="pos">
                <StateSelect
                  value={party.place_of_supply}
                  onChange={(v) => setP({ place_of_supply: v })}
                />
              </Field>
              <Field label="Billing address" id="paddr" wide>
                <Textarea
                  id="paddr"
                  rows={2}
                  value={party.party_address}
                  onChange={(e) => setP({ party_address: e.target.value })}
                />
              </Field>
              <div className="flex items-center gap-2 sm:col-span-2">
                <Checkbox id="same" checked={sameShip} onCheckedChange={(c) => setSameShip(!!c)} />
                <Label htmlFor="same" className="font-normal">
                  Shipping address same as billing
                </Label>
              </div>
              {!sameShip && (
                <Field label="Shipping address" id="pship" wide>
                  <Textarea
                    id="pship"
                    rows={2}
                    value={party.shipping_address}
                    onChange={(e) => setP({ shipping_address: e.target.value })}
                  />
                </Field>
              )}
              {!party.customer_id && (
                <div className="flex items-center gap-2 sm:col-span-2">
                  <Checkbox
                    id="saveparty"
                    checked={saveParty}
                    onCheckedChange={(c) => setSaveParty(!!c)}
                  />
                  <Label htmlFor="saveparty" className="font-normal">
                    Save this party to Customers for next time
                  </Label>
                </div>
              )}
            </div>
          </Panel>

          <Panel>
            <div className="grid gap-3 border-b p-4 md:grid-cols-[minmax(0,1fr)_260px]">
              <div className="grid gap-1.5">
                <Label>Scan to add item</Label>
                <ScanBox
                  onScan={onScan}
                  autoFocus={false}
                  placeholder="Scan barcode or type it, then Enter"
                />
              </div>
              <div className="grid gap-1.5">
                <Label>Or pick a product</Label>
                <Select
                  value=""
                  onValueChange={(id) => {
                    const p = productOptions.find((x) => String(x.id) === id);
                    if (p) addProduct(p);
                  }}
                >
                  <SelectTrigger aria-label="Pick a product">
                    <SelectValue placeholder="Choose product" />
                  </SelectTrigger>
                  <SelectContent>
                    {productOptions.map((p) => (
                      <SelectItem key={p.id} value={String(p.id)}>
                        {p.name} · {qty(p.current_qty)} in stock
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] text-sm">
                <thead>
                  <tr className="border-b bg-muted/60 text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <th className="w-8 px-2 py-2 font-medium">#</th>
                    <th className="px-2 py-2 font-medium">Item</th>
                    <th className="w-24 px-2 py-2 font-medium">HSN</th>
                    <th className="w-24 px-2 py-2 text-right font-medium">Qty</th>
                    <th className="w-20 px-2 py-2 font-medium">Unit</th>
                    <th className="w-28 px-2 py-2 text-right font-medium">Rate</th>
                    <th className="w-20 px-2 py-2 text-right font-medium">Disc %</th>
                    {type === "gst" && <th className="w-24 px-2 py-2 font-medium">GST %</th>}
                    <th className="w-28 px-2 py-2 text-right font-medium">Amount</th>
                    <th className="w-10" />
                  </tr>
                </thead>
                <tbody>
                  {lines.map((l, i) => {
                    const c = calcLine(l, mode);
                    const stock = l.product_id != null ? stockOf.get(l.product_id) : undefined;
                    const short = reduceStock && stock != null && Number(l.qty) > stock;
                    return (
                      <tr key={l.key} className="border-b align-top last:border-0">
                        <td className="num px-2 py-2 text-muted-foreground">{i + 1}</td>
                        <td className="px-2 py-1.5">
                          <Input
                            aria-label={`Item ${i + 1}`}
                            value={l.description}
                            placeholder="Item name"
                            onChange={(e) => setLine(l.key, { description: e.target.value })}
                          />
                          {stock != null && (
                            <div
                              className={`mt-0.5 text-xs ${short ? "text-destructive" : "text-muted-foreground"}`}
                            >
                              {l.barcode && <span className="num">{l.barcode} · </span>}
                              {qty(stock)} in stock{short ? " — not enough" : ""}
                            </div>
                          )}
                        </td>
                        <td className="px-2 py-1.5">
                          <Input
                            aria-label="HSN"
                            className="num"
                            value={l.hsn_code}
                            onChange={(e) => setLine(l.key, { hsn_code: e.target.value })}
                          />
                        </td>
                        <td className="px-2 py-1.5">
                          <Input
                            aria-label="Quantity"
                            type="number"
                            min="0"
                            step="any"
                            className="num text-right"
                            value={l.qty}
                            onChange={(e) => setLine(l.key, { qty: e.target.value })}
                          />
                        </td>
                        <td className="px-2 py-1.5">
                          <Input aria-label="Count unit" value={l.unit} readOnly />
                        </td>
                        <td className="px-2 py-1.5">
                          <Input
                            aria-label="Rate"
                            type="number"
                            min="0"
                            step="any"
                            className="num text-right"
                            value={l.rate}
                            onChange={(e) => setLine(l.key, { rate: e.target.value })}
                          />
                        </td>
                        <td className="px-2 py-1.5">
                          <Input
                            aria-label="Discount percent"
                            type="number"
                            min="0"
                            max="100"
                            step="any"
                            className="num text-right"
                            value={l.discount_pct}
                            onChange={(e) => setLine(l.key, { discount_pct: e.target.value })}
                          />
                        </td>
                        {type === "gst" && (
                          <td className="px-2 py-1.5">
                            <Select
                              value={String(Number(l.gst_rate) || 0)}
                              onValueChange={(v) => setLine(l.key, { gst_rate: v })}
                            >
                              <SelectTrigger aria-label="GST rate">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {GST_RATES.map((g) => (
                                  <SelectItem key={g} value={String(g)}>
                                    {g}%
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </td>
                        )}
                        <td className="num px-2 py-2 text-right font-semibold">
                          {money(c.amount)}
                        </td>
                        <td className="px-1 py-1.5">
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            aria-label="Remove item"
                            onClick={() =>
                              setLines((ls) =>
                                ls.length > 1 ? ls.filter((x) => x.key !== l.key) : [blankLine()],
                              )
                            }
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="border-t p-3">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setLines((ls) => [...ls, blankLine()])}
              >
                <Plus className="size-4" /> Add line
              </Button>
            </div>
          </Panel>
        </div>

        <div className="space-y-4">
          <Panel className="p-4 lg:sticky lg:top-4">
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              Bill total
            </h2>
            <dl className="space-y-1.5 text-sm">
              <Row label="Subtotal" value={totals.subtotal} />
              {totals.discount > 0 && <Row label="Discount" value={-totals.discount} />}
              <Row label="Taxable value" value={totals.taxable} />
              {mode === "intra" && (
                <>
                  <Row label="CGST" value={totals.cgst} />
                  <Row label="SGST" value={totals.sgst} />
                </>
              )}
              {mode === "inter" && <Row label="IGST" value={totals.igst} />}
              <Row label="Round off" value={totals.roundOff} />
              <div className="flex items-baseline justify-between border-t pt-2">
                <dt className="font-semibold">Grand total</dt>
                <dd className="num text-2xl font-bold">₹ {money(totals.grand)}</dd>
              </div>
            </dl>
            <p className="mt-2 text-xs text-muted-foreground">{amountInWords(totals.grand)}</p>
            <div className="mt-4 flex items-center justify-between gap-2 border-t pt-3">
              <Label htmlFor="reduce" className="font-normal">
                Reduce stock for these items
              </Label>
              <Switch id="reduce" checked={reduceStock} onCheckedChange={setReduceStock} />
            </div>
            <div className="mt-3 grid gap-1.5">
              <Label htmlFor="notes">Notes on invoice</Label>
              <Textarea
                id="notes"
                rows={2}
                placeholder="e.g. Vehicle no., PO ref., delivery terms"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
            <Button
              type="submit"
              variant="accent"
              className="mt-4 w-full"
              disabled={save.isPending}
            >
              {save.isPending ? "Saving…" : "Save invoice"}
            </Button>
          </Panel>
        </div>
      </div>
    </form>
  );
}

function Field({
  label,
  id,
  wide,
  children,
}: {
  label: string;
  id: string;
  wide?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className={`grid gap-1.5 ${wide ? "sm:col-span-2" : ""}`}>
      <Label htmlFor={id}>{label}</Label>
      {children}
    </div>
  );
}

function StateSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <Select value={value || ""} onValueChange={onChange}>
      <SelectTrigger>
        <SelectValue placeholder="Choose state" />
      </SelectTrigger>
      <SelectContent>
        {INDIAN_STATES.map((s) => (
          <SelectItem key={s} value={s}>
            {s}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function Row({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex justify-between">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="num">{money(value)}</dd>
    </div>
  );
}
