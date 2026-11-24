export type WarehouseDirection = "in" | "out";

export type WarehouseMovementMeta = {
  warehouse: string;
  direction: WarehouseDirection;
  note: string;
};

const PREFIX = "WH|";

export function formatWarehouseNote(meta: WarehouseMovementMeta) {
  const warehouse = String(meta.warehouse ?? "").replace(/\|/g, "/").trim() || "Main";
  const extra = String(meta.note ?? "").replace(/\|/g, "/").trim();
  return `${PREFIX}${warehouse}|${meta.direction === "out" ? "OUT" : "IN"}|${extra}`;
}

export function parseWarehouseNote(note: string | null | undefined): WarehouseMovementMeta | null {
  if (!note || !note.startsWith(PREFIX)) return null;
  const parts = note.slice(PREFIX.length).split("|");
  const warehouse = (parts[0] ?? "").trim() || "Main";
  const dir = (parts[1] ?? "").trim().toUpperCase();
  const extra = parts.slice(2).join("|").trim();
  return {
    warehouse,
    direction: dir === "OUT" ? "out" : "in",
    note: extra,
  };
}

export function isWarehouseMovement(note: string | null | undefined) {
  return parseWarehouseNote(note) !== null;
}

export function warehouseQtyChange(direction: WarehouseDirection, qty: number | string) {
  const q = Math.abs(Number(qty) || 0);
  return direction === "in" ? q : -q;
}
