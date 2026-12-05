export function positiveQuantity(value: unknown) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0;
}

export function quantityError(value: unknown, available?: number) {
  if (!positiveQuantity(value)) return "Enter a quantity greater than zero.";
  if (available != null && Number(value) > available)
    return `Only ${available} available for this entry.`;
  return null;
}

export function nextScannedQuantity(
  currentSelection: unknown,
  scannedSelection: string,
  currentQuantity: unknown,
) {
  if (String(currentSelection ?? "") !== scannedSelection) return 1;
  const quantity = Number(currentQuantity);
  return Number.isFinite(quantity) && quantity > 0 ? quantity + 1 : 1;
}

export function labelCount(value: unknown) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.max(0, Math.min(500, Math.floor(n))) : 0;
}

export function materialError(
  materials: { purchase_id: string; used_qty: string }[],
  lots: { value: string; available: number }[],
) {
  if (!materials.length) return "Add at least one raw material lot.";
  const totals = new Map<string, number>();
  for (const material of materials) {
    if (!material.purchase_id) return "Choose a purchase lot for every material.";
    if (!positiveQuantity(material.used_qty))
      return "Enter a positive quantity for every material.";
    totals.set(
      material.purchase_id,
      (totals.get(material.purchase_id) ?? 0) + Number(material.used_qty),
    );
  }
  for (const [id, total] of totals) {
    const lot = lots.find((l) => l.value === id);
    if (!lot) return "This lot is no longer available. Refresh and choose another lot.";
    if (total > lot.available)
      return `Combined usage exceeds the ${lot.available} available in this lot.`;
  }
  return null;
}
