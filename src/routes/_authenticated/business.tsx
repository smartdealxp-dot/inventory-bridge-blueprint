import { useEffect, useState, type ChangeEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { PageHeader, Panel } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useMe } from "@/hooks/use-me";
import { must } from "@/lib/db";
import { companyQuery, INVOICE_LOGO_KEY } from "@/lib/company";
import { INDIAN_STATES } from "@/lib/states";
import { pageHead } from "@/lib/meta";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/business")({
  head: () => pageHead("Business details", "Your business name, logo, GSTIN and address printed on invoices."),
  component: BusinessPage,
});

const FIELDS = ["name", "gstin", "phone", "email", "address", "state", "bank_details", "terms", "gst_prefix", "non_gst_prefix"] as const;
type Key = (typeof FIELDS)[number];
type F = Partial<Record<Key, string>>;
const MAX_LOGO_BYTES = 512 * 1024;
const LOGO_TYPES = ["image/png", "image/jpeg", "image/webp"];

function BusinessPage() {
  const me = useMe();
  const qc = useQueryClient();
  const c = useQuery(companyQuery);
  const [v, setV] = useState<F>({ gst_prefix: "INV", non_gst_prefix: "EST" });
  const [logo, setLogo] = useState<string | null>(null);
  useEffect(() => {
    if (c.data) setV(Object.fromEntries(FIELDS.map((k) => [k, String((c.data as Record<string, unknown>)[k] ?? "")])) as F);
  }, [c.data]);
  useEffect(() => {
    try {
      setLogo(localStorage.getItem(INVOICE_LOGO_KEY));
    } catch (e) {
      toast.error(`Could not load the invoice logo: ${(e as Error).message}`);
    }
  }, []);
  const set = (k: Key, val: string) => setV((x) => ({ ...x, [k]: val }));
  const isAdmin = !!me.data?.isAdmin;

  function uploadLogo(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!LOGO_TYPES.includes(file.type)) {
      toast.error("Choose a PNG, JPG or WebP image.");
      return;
    }
    if (file.size > MAX_LOGO_BYTES) {
      toast.error("The logo must be 512 KB or smaller.");
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => toast.error("Could not read the selected logo.");
    reader.onload = () => {
      if (typeof reader.result !== "string") {
        toast.error("Could not read the selected logo.");
        return;
      }
      try {
        localStorage.setItem(INVOICE_LOGO_KEY, reader.result);
        setLogo(reader.result);
        toast.success("Invoice logo saved in this browser.");
      } catch (e) {
        toast.error(`Could not save the invoice logo: ${(e as Error).message}`);
      }
    };
    reader.readAsDataURL(file);
  }

  function removeLogo() {
    try {
      localStorage.removeItem(INVOICE_LOGO_KEY);
      setLogo(null);
      toast.success("Invoice logo removed.");
    } catch (e) {
      toast.error(`Could not remove the invoice logo: ${(e as Error).message}`);
    }
  }

  const save = useMutation({
    mutationFn: async () => {
      const row = Object.fromEntries(FIELDS.map((k) => [k, v[k]?.trim() || null]));
      must(
        await supabase.from("company_settings").upsert({
          id: 1,
          ...row,
          name: v.name?.trim() ?? "",
          gst_prefix: v.gst_prefix?.trim() || "INV",
          non_gst_prefix: v.non_gst_prefix?.trim() || "EST",
          updated_at: new Date().toISOString(),
        }),
      );
    },
    onSuccess: () => {
      toast.success("Business details saved");
      qc.invalidateQueries({ queryKey: ["company"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const field = (k: Key, label: string, props: Record<string, unknown> = {}) => (
    <div className="grid gap-1.5">
      <Label htmlFor={k}>{label}</Label>
      <Input id={k} value={v[k] ?? ""} disabled={!isAdmin} onChange={(e) => set(k, e.target.value)} {...props} />
    </div>
  );

  return (
    <>
      <PageHeader title="Business details" description="Printed at the top of every invoice. Your state decides CGST + SGST or IGST." />
      <Panel className="p-5">
        <form
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
        >
          {field("name", "Business name", { required: true })}
          {field("gstin", "GSTIN", { className: "num uppercase" })}
          {field("phone", "Phone")}
          {field("email", "Email", { type: "email" })}
          <div className="grid gap-1.5">
            <Label>State</Label>
            <Select value={v.state || ""} disabled={!isAdmin} onValueChange={(x) => set("state", x)}>
              <SelectTrigger>
                <SelectValue placeholder="Choose state" />
              </SelectTrigger>
              <SelectContent>
                {INDIAN_STATES.map((s) => (
                  <SelectItem key={s} value={s}>{s}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {field("gst_prefix", "GST invoice prefix")}
            {field("non_gst_prefix", "Non-GST bill prefix")}
          </div>
          <div className="grid gap-1.5 sm:col-span-2">
            <Label htmlFor="address">Address</Label>
            <Textarea id="address" value={v.address ?? ""} disabled={!isAdmin} onChange={(e) => set("address", e.target.value)} />
          </div>
          <div className="grid gap-1.5 sm:col-span-2">
            <Label htmlFor="invoice-logo">Invoice logo</Label>
            <div className="flex flex-wrap items-center gap-3">
              <Input
                id="invoice-logo"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                disabled={!isAdmin}
                onChange={uploadLogo}
                className="max-w-sm"
              />
              {logo && <img src={logo} alt="Invoice logo preview" className="max-h-14 max-w-36 object-contain" />}
              {logo && isAdmin && (
                <Button type="button" variant="outline" onClick={removeLogo}>
                  <Trash2 className="size-4" /> Remove logo
                </Button>
              )}
              {!logo && <Upload className="size-4 text-muted-foreground" aria-hidden="true" />}
            </div>
            <p className="text-xs text-muted-foreground">PNG, JPG or WebP, up to 512 KB. Saved in this browser and included on invoices.</p>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="bank">Bank details</Label>
            <Textarea id="bank" placeholder="Bank, A/c no., IFSC" value={v.bank_details ?? ""} disabled={!isAdmin} onChange={(e) => set("bank_details", e.target.value)} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="terms">Terms & conditions</Label>
            <Textarea id="terms" value={v.terms ?? ""} disabled={!isAdmin} onChange={(e) => set("terms", e.target.value)} />
          </div>
          <p className="text-xs text-muted-foreground sm:col-span-2">
            Invoice numbers are made automatically, e.g. {v.gst_prefix || "INV"}/2026-27/0001, and restart every April.
          </p>
          {isAdmin && (
            <div className="sm:col-span-2">
              <Button type="submit" disabled={save.isPending}>{save.isPending ? "Saving…" : "Save details"}</Button>
            </div>
          )}
        </form>
      </Panel>
    </>
  );
}
