import { ScanBarcode } from "lucide-react";
import { money, packWeightLabel, qty, quantityLabel, quantityUnitLabel } from "@/lib/stock";

export type ProductScanInfo = {
  name?: string | null;
  barcode?: string | null;
  price?: number | string | null;
  unit?: string | null;
  type?: string | null;
  hsn_code?: string | null;
  gst_rate?: number | string | null;
  current_qty?: number | string | null;
  weight_per_unit?: number | string | null;
  quantity_unit?: string | null;
  status?: boolean | null;
  created_at?: string | null;
  available_qty?: number | string | null;
  batch_no?: string | null;
  expiry_date?: string | null;
  party?: string | null;
  description?: string | null;
};

export function ProductScanDetails({ product }: { product: ProductScanInfo }) {
  const details = [
    product.price != null && product.price !== ""
      ? { label: "Rate / unit", value: `₹ ${money(product.price)}` }
      : null,
    product.unit ? { label: "Weight unit", value: product.unit } : null,
    product.quantity_unit
      ? { label: "Count unit", value: quantityUnitLabel(product.quantity_unit) }
      : null,
    product.type
      ? {
          label: "Category",
          value:
            product.type === "purchase"
              ? "Raw material"
              : product.type === "sales"
                ? "Finished goods"
                : product.type,
        }
      : null,
    product.hsn_code ? { label: "HSN / SAC", value: product.hsn_code } : null,
    product.gst_rate != null && product.gst_rate !== ""
      ? { label: "GST", value: `${Number(product.gst_rate)}%` }
      : null,
    product.current_qty != null
      ? {
          label: "Current stock",
          value: `${quantityLabel(product.current_qty, product.quantity_unit)}${packWeightLabel(product.current_qty, product.weight_per_unit, product.unit) ? ` · ${packWeightLabel(product.current_qty, product.weight_per_unit, product.unit)}` : ""}`,
        }
      : null,
    Number(product.weight_per_unit) > 0
      ? {
          label: "Weight per unit",
          value:
            packWeightLabel(1, product.weight_per_unit, product.unit) ??
            qty(product.weight_per_unit),
        }
      : null,
    product.status != null
      ? { label: "Status", value: product.status ? "Active" : "Inactive" }
      : null,
    product.available_qty != null
      ? {
          label: "Available",
          value: `${quantityLabel(product.available_qty, product.quantity_unit)}${packWeightLabel(product.available_qty, product.weight_per_unit, product.unit) ? ` · ${packWeightLabel(product.available_qty, product.weight_per_unit, product.unit)}` : ""}`,
        }
      : null,
    product.created_at
      ? { label: "Created", value: new Date(product.created_at).toLocaleDateString("en-IN") }
      : null,
    product.batch_no ? { label: "Batch / lot", value: product.batch_no } : null,
    product.expiry_date ? { label: "Expiry", value: product.expiry_date } : null,
    product.party ? { label: "Party", value: product.party } : null,
  ].filter((detail): detail is { label: string; value: string } => detail !== null);

  return (
    <section
      aria-label="Product details"
      aria-live="polite"
      className="rounded-xl border bg-muted/30 p-4 sm:col-span-2"
    >
      <div className="flex items-start gap-3">
        <div className="rounded-lg bg-primary/10 p-2 text-primary">
          <ScanBarcode className="size-5" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium uppercase tracking-wide text-primary">
            Product details
          </p>
          <h3 className="truncate text-base font-semibold">{product.name ?? "Scanned product"}</h3>
          {product.barcode && (
            <p className="num mt-0.5 text-xs text-muted-foreground">{product.barcode}</p>
          )}
        </div>
      </div>
      {details.length > 0 && (
        <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
          {details.map((detail) => (
            <div key={detail.label} className="min-w-0">
              <dt className="text-xs text-muted-foreground">{detail.label}</dt>
              <dd className="break-words text-sm font-medium">{detail.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {product.description && (
        <div className="mt-4 border-t pt-3">
          <p className="text-xs text-muted-foreground">Description</p>
          <p className="mt-1 whitespace-pre-wrap text-sm">{product.description}</p>
        </div>
      )}
    </section>
  );
}
