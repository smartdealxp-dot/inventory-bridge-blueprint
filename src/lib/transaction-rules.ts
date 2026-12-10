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

export type SubProductLine = {
  product_id: string;
  name: string;
  barcode: string;
  qty: string;
  unit: string;
  weight: string;
  weight_unit: "g" | "kg";
};

export function totalSubProductWeight(quantity: unknown, weightPerUnit: unknown) {
  const qty = Number(quantity);
  const weight = Number(weightPerUnit);
  return Number.isFinite(qty) && Number.isFinite(weight) ? qty * weight : 0;
}

export function addScannedSubProduct(
  lines: SubProductLine[],
  product: { id: string | number; name: string; barcode: string; unit?: string | null },
) {
  const productId = String(product.id);
  const existing = lines.findIndex((line) => line.product_id === productId);
  if (existing >= 0) {
    return lines.map((line, index) =>
      index === existing
        ? { ...line, qty: String(nextScannedQuantity(productId, productId, line.qty)) }
        : line,
    );
  }
  return [
    ...lines,
    {
      product_id: productId,
      name: product.name,
      barcode: product.barcode,
      qty: "1",
      unit: product.unit ?? "",
      weight: "0",
      weight_unit: "kg" as const,
    },
  ];
}

export function subProductError(
  lines: SubProductLine[],
  products: { id: string; available: number }[],
) {
  const totals = new Map<string, number>();
  for (const line of lines) {
    if (!line.product_id) return "Choose a stock product for every sub-product.";
    if (!line.name.trim()) return "Enter a name for every sub-product.";
    if (!positiveQuantity(line.qty)) return "Enter a positive quantity for every sub-product.";
    const weight = Number(line.weight);
    if (!Number.isFinite(weight) || weight < 0) return "Sub-product weight cannot be negative.";
    totals.set(line.product_id, (totals.get(line.product_id) ?? 0) + Number(line.qty));
  }
  for (const [id, total] of totals) {
    const product = products.find((item) => item.id === id);
    if (!product) return "A sub-product's stock product is no longer available.";
    if (total > product.available)
      return `Combined sub-product quantity exceeds the ${product.available} available stock.`;
  }
  return null;
}
