/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabase } from "@/integrations/supabase/client";
import type { Option, Row } from "@/components/crud-page";

async function all(table: string, select = "*", filter?: (q: any) => any) {
  let q = (supabase as any).from(table).select(select);
  if (filter) q = filter(q);
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []) as Row[];
}

export const opts = (rows: Row[], label: (r: Row) => string): Option[] =>
  rows.map((r) => ({ value: String(r.id ?? r.purchase_id ?? r.production_id), label: label(r), data: r }));

export async function loadMasters() {
  const [products, suppliers, customers] = await Promise.all([
    all("products", "id,name,type,unit,price,status"),
    all("suppliers", "id,name,status"),
    all("customers", "id,name,status"),
  ]);
  return { products, suppliers, customers };
}

export async function loadPurchaseLots() {
  const m = await loadMasters();
  const lots = await all("purchase_stock");
  return { ...m, lots };
}

export async function loadBatches() {
  const m = await loadMasters();
  const batches = await all("production_stock");
  const sales = await all("sales", "id,customer_id,production_id,product_id,sales_name,invoice_no,qty,price,unit");
  const returns = await all("sales_returns", "sale_id,return_qty");
  return { ...m, batches, sales, returns };
}

export const nameOf = (rows: Row[] | undefined, id: any) =>
  rows?.find((r) => String(r.id) === String(id))?.name ?? "—";
