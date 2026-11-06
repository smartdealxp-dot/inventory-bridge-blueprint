/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabase } from "@/integrations/supabase/client";
import { loadMasters } from "@/lib/lookups";

async function fetchAll(table: string) {
  const { data, error } = await (supabase as any).from(table).select("*");
  if (error) throw error;
  return (data ?? []) as any[];
}

export async function loadInsights() {
  const [m, raw, fin, pur, sal, sret, pret] = await Promise.all([
    loadMasters(),
    fetchAll("purchase_stock"),
    fetchAll("production_stock"),
    fetchAll("purchases"),
    fetchAll("sales"),
    fetchAll("sales_returns"),
    fetchAll("purchase_returns"),
  ]);
  return { m, raw, fin, pur, sal, sret, pret };
}

export function byMonth(rows: any[], dateKey: string, value: (r: any) => number) {
  const map = new Map<string, number>();
  for (const r of rows) {
    const k = String(r[dateKey] ?? r.created_at ?? "").slice(0, 7);
    if (!k) continue;
    map.set(k, (map.get(k) ?? 0) + value(r));
  }
  return [...map.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([month, total]) => ({ month, total }));
}

export function topBy(rows: any[], key: string, value: (r: any) => number, names: any[], limit = 6) {
  const map = new Map<string, number>();
  for (const r of rows) map.set(String(r[key]), (map.get(String(r[key])) ?? 0) + value(r));
  return [...map.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([id, total]) => ({ name: names.find((x) => String(x.id) === id)?.name ?? "—", total }));
}
