import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { packWeightLabel, qty, quantityLabel } from "@/lib/stock";
import { totalSubProductWeight } from "@/lib/transaction-rules";

export type ProductionSubProductDetail = {
  id?: number;
  product_id?: number;
  name: string;
  barcode?: string | null;
  qty: number | string;
  unit?: string | null;
  weight: number | string;
  weight_unit?: string | null;
  created_at?: string;
  stock_product?: { name: string } | null;
};

export type ProductionDetail = {
  id: number;
  batch_no?: string | null;
  manufactured_on?: string | null;
  qty: number | string;
  unit?: string | null;
  operator_name?: string | null;
  product?: {
    name: string;
    qty?: number | string | null;
    unit?: string | null;
    quantity_unit?: string | null;
  } | null;
  production_materials?: {
    id: number;
    used_qty: number | string;
    product?: {
      name: string;
      qty?: number | string | null;
      unit?: string | null;
      quantity_unit?: string | null;
    } | null;
    purchase?: { batch_no: string | null; unit: string | null } | null;
  }[];
  production_subproducts?: ProductionSubProductDetail[];
};

export function ProductionDetailsDialog({
  production,
  onClose,
}: {
  production: ProductionDetail | null;
  onClose: () => void;
}) {
  return (
    <Dialog open={!!production} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        {production && (
          <>
            <DialogHeader>
              <DialogTitle>{production.product?.name ?? "Production batch"}</DialogTitle>
              <DialogDescription>
                Batch {production.batch_no ?? "—"} ·{" "}
                {production.manufactured_on?.slice(0, 10) ?? "No date"}
              </DialogDescription>
            </DialogHeader>
            <div className="grid grid-cols-2 gap-3 rounded-md border bg-muted/30 p-3 text-sm sm:grid-cols-3">
              <div>
                <p className="text-xs text-muted-foreground">Produced</p>
                <p className="num font-semibold">
                  {quantityLabel(production.qty, production.product?.quantity_unit)}
                  {packWeightLabel(
                    production.qty,
                    production.product?.qty,
                    production.product?.unit,
                  )
                    ? ` · ${packWeightLabel(production.qty, production.product?.qty, production.product?.unit)}`
                    : ""}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Operator</p>
                <p className="font-medium">{production.operator_name || "—"}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Sub-products</p>
                <p className="num font-semibold">
                  {production.production_subproducts?.length ?? 0}
                </p>
              </div>
            </div>
            <section>
              <h3 className="mb-2 text-sm font-semibold">Raw material used</h3>
              <div className="overflow-x-auto rounded-md border">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b bg-muted/60 text-left text-xs uppercase text-muted-foreground">
                      <th className="px-3 py-2 font-medium">Material</th>
                      <th className="px-3 py-2 font-medium">Lot</th>
                      <th className="px-3 py-2 text-right font-medium">Quantity</th>
                    </tr>
                  </thead>
                  <tbody>
                    {production.production_materials?.map((material) => (
                      <tr key={material.id} className="border-b last:border-0">
                        <td className="px-3 py-2">{material.product?.name ?? "—"}</td>
                        <td className="num px-3 py-2">{material.purchase?.batch_no ?? "—"}</td>
                        <td className="num px-3 py-2 text-right">
                          {quantityLabel(material.used_qty, material.product?.quantity_unit)}
                          {packWeightLabel(
                            material.used_qty,
                            material.product?.qty,
                            material.product?.unit,
                          )
                            ? ` · ${packWeightLabel(material.used_qty, material.product?.qty, material.product?.unit)}`
                            : ""}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
            <section>
              <h3 className="mb-2 text-sm font-semibold">Sub-products and weight</h3>
              {production.production_subproducts?.length ? (
                <div className="overflow-x-auto rounded-md border">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b bg-muted/60 text-left text-xs uppercase text-muted-foreground">
                        <th className="px-3 py-2 font-medium">Sub-product</th>
                        <th className="px-3 py-2 font-medium">Stock product</th>
                        <th className="px-3 py-2 font-medium">Barcode</th>
                        <th className="px-3 py-2 text-right font-medium">Quantity</th>
                        <th className="px-3 py-2 text-right font-medium">Weight per unit</th>
                        <th className="px-3 py-2 text-right font-medium">Total weight</th>
                      </tr>
                    </thead>
                    <tbody>
                      {production.production_subproducts.map((subProduct) => (
                        <tr key={subProduct.id} className="border-b last:border-0">
                          <td className="px-3 py-2 font-medium">{subProduct.name}</td>
                          <td className="px-3 py-2">{subProduct.stock_product?.name ?? "—"}</td>
                          <td className="num px-3 py-2">{subProduct.barcode || "—"}</td>
                          <td className="num px-3 py-2 text-right">
                            {qty(subProduct.qty)} {subProduct.unit ?? ""}
                          </td>
                          <td className="num px-3 py-2 text-right">
                            {qty(subProduct.weight)} {subProduct.weight_unit ?? "kg"}
                          </td>
                          <td className="num px-3 py-2 text-right">
                            {qty(totalSubProductWeight(subProduct.qty, subProduct.weight))}{" "}
                            {subProduct.weight_unit ?? "kg"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="rounded-md border border-dashed p-4 text-center text-sm text-muted-foreground">
                  No sub-products were recorded for this batch.
                </p>
              )}
            </section>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
