// Data access on Lovable Cloud. RLS decides who can read/write; these helpers
// only add friendly errors and a CrudPage-compatible data source.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabase } from "@/integrations/supabase/client";
import type { DataSource, Option, Row } from "@/components/crud-page";

const sb = supabase as any;

export function friendly(message: string) {
  if (/row-level security|permission denied/i.test(message))
    return "You don't have permission to do this.";
  if (/violates foreign key/i.test(message))
    return "This record is used elsewhere and can't be changed this way.";
  if (/duplicate key/i.test(message)) return "A record with these details already exists.";
  return message;
}

export function must<T>(r: { data: T; error: { message: string } | null }): T {
  if (r.error) throw new Error(friendly(r.error.message));
  return r.data;
}

export async function rowsOf(table: string, select = "*", build?: (q: any) => any): Promise<Row[]> {
  let q = sb.from(table).select(select);
  if (build) q = build(q);
  return (must(await q) as Row[]) ?? [];
}

export async function insertAndReturn(table: string, payload: Row, select = "*"): Promise<Row> {
  return must(await sb.from(table).insert(payload).select(select).single()) as Row;
}

export function tableSource(table: string, select = "*", list?: () => Promise<Row[]>): DataSource {
  return {
    list: list ?? (() => rowsOf(table, select, (q) => q.order("id", { ascending: false }))),
    save: async (payload, editing) => {
      const saved = must<{ id: number }>(
        editing
          ? await sb.from(table).update(payload).eq("id", editing.id).select("id").single()
          : await sb.from(table).insert(payload).select("id").single(),
      );
      return Number(saved.id);
    },
    remove: async (row) => {
      must(await sb.from(table).delete().eq("id", row.id));
    },
  };
}

export async function rpc<T = unknown>(fn: string, args: Record<string, unknown>): Promise<T> {
  return must(await sb.rpc(fn, args)) as T;
}

export const toOptions = (rows: Row[], label: (r: Row) => string): Option[] =>
  rows.map((r) => ({ value: String(r.id), label: label(r), data: r }));

export const sumBy = (rows: Row[], key: string) =>
  rows.reduce((a, r) => a + Number(r[key] ?? 0), 0);
