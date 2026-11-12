import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { PageHeader, Panel } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useMe } from "@/hooks/use-me";
import { must } from "@/lib/db";
import { INDIAN_STATES } from "@/lib/states";
import { pageHead } from "@/lib/meta";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/business")({
  head: () => pageHead("Business details", "Your business name, GSTIN and address printed on invoices."),
  component: BusinessPage,
});

export const companyQuery = {
  queryKey: ["company"],
  queryFn: async () => must(await supabase.from("company_settings").select("*").eq("id", 1).maybeSingle()),
};

const FIELDS = ["name", "gstin", "phone", "email", "address", "state", "bank_details", "terms", "gst_prefix", "non_gst_prefix"] as const;
type Key = (typeof FIELDS)[number];
type F = Partial<Record<Key, string>>;

function BusinessPage() {
  const me = useMe();
  const qc = useQueryClient();
  const c = useQuery(companyQuery);
  const [v, setV] = useState<F>({ gst_prefix: "INV", non_gst_prefix: "EST" });
  useEffect(() => {
    if (c.data) setV(Object.fromEntries(FIELDS.map((k) => [k, String((c.data as Record<string, unknown>)[k] ?? "")])) as F);
  }, [c.data]);
  const set = (k: Key, val: string) => setV((x) => ({ ...x, [k]: val }));
  const isAdmin = !!me.data?.isAdmin;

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
