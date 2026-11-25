import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Download, Plus, Printer } from "lucide-react";
import { toast } from "sonner";
import { PageHeader, Panel } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { useMe } from "@/hooks/use-me";
import { must, rowsOf } from "@/lib/db";
import { companyQuery, INVOICE_LOGO_KEY } from "@/lib/company";
import { amountInWords } from "@/lib/billing";
import { money, qty } from "@/lib/stock";
import { pageHead } from "@/lib/meta";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/invoices/$id")({
  head: () => pageHead("Invoice", "View, print or download the invoice as PDF."),
  component: InvoicePage,
});

function InvoicePage() {
  const { id } = Route.useParams();
  const me = useMe();
  const company = useQuery(companyQuery);
  const inv = useQuery({
    queryKey: ["invoices", id],
    queryFn: async () => must(await supabase.from("invoices").select("*").eq("id", Number(id)).maybeSingle()),
  });
  const items = useQuery({
    queryKey: ["invoices", id, "items"],
    queryFn: () => rowsOf("invoice_items", "*", (q) => q.eq("invoice_id", Number(id)).order("line_no")),
  });
  const sheet = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const [logo, setLogo] = useState<string | null>(null);
  useEffect(() => {
    try {
      setLogo(localStorage.getItem(INVOICE_LOGO_KEY));
    } catch (e) {
      toast.error(`Could not load the invoice logo: ${(e as Error).message}`);
    }
  }, []);

  async function downloadPdf() {
    if (!sheet.current || !inv.data) return;
    setBusy(true);
    try {
      const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import("html2canvas-pro"), import("jspdf")]);
      const canvas = await html2canvas(sheet.current, { scale: 2, backgroundColor: "#ffffff", useCORS: true });
      const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
      const pw = pdf.internal.pageSize.getWidth();
      const ph = pdf.internal.pageSize.getHeight();
      const margin = 8;
      const w = pw - margin * 2;
      const pageHpx = ((ph - margin * 2) * canvas.width) / w;
      let y = 0;
      let first = true;
      while (y < canvas.height) {
        const slice = document.createElement("canvas");
        slice.width = canvas.width;
        slice.height = Math.min(pageHpx, canvas.height - y);
        slice.getContext("2d")?.drawImage(canvas, 0, y, canvas.width, slice.height, 0, 0, canvas.width, slice.height);
        if (!first) pdf.addPage();
        pdf.addImage(slice.toDataURL("image/jpeg", 0.95), "JPEG", margin, margin, w, (slice.height * w) / canvas.width);
        first = false;
        y += pageHpx;
      }
      pdf.save(`${inv.data.invoice_no.replace(/\//g, "-")}.pdf`);
    } catch (e) {
      toast.error(`Could not make the PDF: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  if (inv.isLoading) return <Panel className="p-8 text-center text-sm text-muted-foreground">Loading invoice…</Panel>;
  if (!inv.data) {
    return (
      <Panel className="p-8 text-center text-sm">
        Invoice not found. <Link to="/invoices" className="font-semibold underline">Back to invoices</Link>
      </Panel>
    );
  }

  const v = inv.data;
  const c = company.data;
  const lines = items.data ?? [];
  const isGst = v.invoice_type === "gst";
  const inter = v.tax_mode === "inter";
  const title = isGst ? "Tax Invoice" : "Bill of Supply";
  const ship = v.shipping_address || v.party_address;

  return (
    <>
      <div className="no-print">
        <PageHeader
          title={v.invoice_no}
          description={`${isGst ? "GST" : "Non-GST"} bill for ${v.party_name}`}
          actions={
            <>
              <Button variant="outline" asChild>
                <Link to="/invoices"><ArrowLeft className="size-4" /> All invoices</Link>
              </Button>
              {me.data?.canManage && (
                <Button variant="outline" asChild>
                  <Link to="/invoices/new"><Plus className="size-4" /> New</Link>
                </Button>
              )}
              <Button variant="outline" onClick={downloadPdf} disabled={busy}>
                <Download className="size-4" /> {busy ? "Making PDF…" : "Download PDF"}
              </Button>
              <Button variant="accent" onClick={() => window.print()}>
                <Printer className="size-4" /> Print
              </Button>
            </>
          }
        />
      </div>

      <div className="overflow-x-auto">
        <div ref={sheet} className="print-area invoice-sheet mx-auto min-w-[760px] max-w-[900px] border bg-card p-8 text-[12px] leading-snug text-card-foreground shadow-panel">
          <div className="flex items-start justify-between gap-6 border-b-2 border-foreground pb-3">
            <div className="flex items-start gap-3">
              {logo && <img src={logo} alt="Business logo" className="max-h-16 max-w-36 object-contain" />}
              <div>
                <div className="text-xl font-bold">{c?.name || "Your business name"}</div>
                {c?.address && <div className="whitespace-pre-line">{c.address}</div>}
                <div>
                  {c?.state && <span>State: {c.state}</span>}
                  {c?.phone && <span> · Ph: {c.phone}</span>}
                  {c?.email && <span> · {c.email}</span>}
                </div>
                {c?.gstin && <div className="num font-semibold">GSTIN: {c.gstin}</div>}
              </div>
            </div>
            <div className="text-right">
              <div className="text-lg font-bold uppercase tracking-wider">{title}</div>
              <div className="text-[10px] uppercase text-muted-foreground">Original for recipient</div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4 border-b py-3">
            <Info label="Invoice no." value={v.invoice_no} mono />
            <Info label="Date" value={new Date(`${v.invoice_date}T00:00:00`).toLocaleDateString("en-IN")} />
            <Info label="Place of supply" value={v.place_of_supply || v.party_state || "—"} />
          </div>

          <div className="grid grid-cols-2 gap-6 border-b py-3">
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Bill to</div>
              <div className="font-semibold">{v.party_name}</div>
              {v.party_address && <div className="whitespace-pre-line">{v.party_address}</div>}
              {v.party_state && <div>State: {v.party_state}</div>}
              {v.party_contact && <div>Ph: {v.party_contact}</div>}
              {v.party_email && <div>{v.party_email}</div>}
              {v.party_gstin && <div className="num font-semibold">GSTIN: {v.party_gstin}</div>}
            </div>
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Ship to</div>
              <div className="font-semibold">{v.party_name}</div>
              {ship ? <div className="whitespace-pre-line">{ship}</div> : <div>—</div>}
            </div>
          </div>

          <table className="mt-3 w-full border-collapse">
            <thead>
              <tr className="border-y bg-muted text-left text-[10px] uppercase tracking-wide">
                <th className="px-1.5 py-1.5">#</th>
                <th className="px-1.5 py-1.5">Item</th>
                <th className="px-1.5 py-1.5">HSN</th>
                <th className="px-1.5 py-1.5 text-right">Qty</th>
                <th className="px-1.5 py-1.5 text-right">Rate</th>
                <th className="px-1.5 py-1.5 text-right">Disc</th>
                <th className="px-1.5 py-1.5 text-right">Taxable</th>
                {isGst && <th className="px-1.5 py-1.5 text-right">GST%</th>}
                {isGst && !inter && <th className="px-1.5 py-1.5 text-right">CGST</th>}
                {isGst && !inter && <th className="px-1.5 py-1.5 text-right">SGST</th>}
                {isGst && inter && <th className="px-1.5 py-1.5 text-right">IGST</th>}
                <th className="px-1.5 py-1.5 text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((l) => (
                <tr key={l.id} className="border-b">
                  <td className="num px-1.5 py-1.5">{l.line_no}</td>
                  <td className="px-1.5 py-1.5">{l.description}</td>
                  <td className="num px-1.5 py-1.5">{l.hsn_code ?? ""}</td>
                  <td className="num px-1.5 py-1.5 text-right">{qty(l.qty)} {l.unit ?? ""}</td>
                  <td className="num px-1.5 py-1.5 text-right">{money(l.rate)}</td>
                  <td className="num px-1.5 py-1.5 text-right">{Number(l.discount) ? money(l.discount) : "—"}</td>
                  <td className="num px-1.5 py-1.5 text-right">{money(l.taxable)}</td>
                  {isGst && <td className="num px-1.5 py-1.5 text-right">{Number(l.gst_rate)}%</td>}
                  {isGst && !inter && <td className="num px-1.5 py-1.5 text-right">{money(l.cgst)}</td>}
                  {isGst && !inter && <td className="num px-1.5 py-1.5 text-right">{money(l.sgst)}</td>}
                  {isGst && inter && <td className="num px-1.5 py-1.5 text-right">{money(l.igst)}</td>}
                  <td className="num px-1.5 py-1.5 text-right font-semibold">{money(l.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="mt-3 grid grid-cols-[1fr_260px] gap-6">
            <div className="space-y-2">
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Amount in words</div>
                <div className="font-medium">{amountInWords(Number(v.grand_total))}</div>
              </div>
              {v.notes && (
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Notes</div>
                  <div className="whitespace-pre-line">{v.notes}</div>
                </div>
              )}
              {c?.bank_details && (
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Bank details</div>
                  <div className="whitespace-pre-line">{c.bank_details}</div>
                </div>
              )}
            </div>
            <dl className="space-y-1">
              <Tot label="Subtotal" value={v.subtotal} />
              {Number(v.discount_total) > 0 && <Tot label="Discount" value={-Number(v.discount_total)} />}
              <Tot label="Taxable value" value={v.taxable_total} />
              {isGst && !inter && <Tot label="CGST" value={v.cgst_total} />}
              {isGst && !inter && <Tot label="SGST" value={v.sgst_total} />}
              {isGst && inter && <Tot label="IGST" value={v.igst_total} />}
              <Tot label="Round off" value={v.round_off} />
              <div className="flex justify-between border-y-2 border-foreground py-1.5 text-sm font-bold">
                <dt>Grand total</dt>
                <dd className="num">₹ {money(v.grand_total)}</dd>
              </div>
            </dl>
          </div>

          <div className="mt-8 grid grid-cols-2 gap-6">
            <div>
              {c?.terms && (
                <>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Terms & conditions</div>
                  <div className="whitespace-pre-line text-[11px]">{c.terms}</div>
                </>
              )}
            </div>
            <div className="text-right">
              <div className="font-semibold">For {c?.name || "your business"}</div>
              <div className="mt-12 border-t pt-1 text-[11px] text-muted-foreground">Authorised signatory</div>
            </div>
          </div>
          {!isGst && <div className="mt-4 text-center text-[10px] text-muted-foreground">This is a non-GST bill. No tax has been charged.</div>}
        </div>
      </div>
    </>
  );
}

function Info({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className={`font-semibold ${mono ? "num" : ""}`}>{value}</div>
    </div>
  );
}

function Tot({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="flex justify-between">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="num">{money(value)}</dd>
    </div>
  );
}
