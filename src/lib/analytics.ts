type AnalyticsRow = {
  created_at?: string | null;
  sale_date?: string | null;
  purchase_date?: string | null;
  qty?: number | string | null;
  return_qty?: number | string | null;
  price?: number | string | null;
  product_id?: number | string | null;
  customer_id?: number | string | null;
  product?: { name?: string | null } | null;
  customer?: { name?: string | null } | null;
};

export type AnalyticsData = {
  sales: AnalyticsRow[];
  purchases: AnalyticsRow[];
  salesReturns: AnalyticsRow[];
  purchaseReturns: AnalyticsRow[];
};

type RankedMetric = { name: string; quantity: number; value: number };

function rowDate(row: AnalyticsRow, key: "sale_date" | "purchase_date" | "created_at") {
  return String(row[key] ?? row.created_at ?? "").slice(0, 10);
}

function amount(row: AnalyticsRow, quantityKey: "qty" | "return_qty") {
  const quantity = Number(row[quantityKey] ?? 0);
  const price = Number(row.price ?? 0);
  return (Number.isFinite(quantity) ? quantity : 0) * (Number.isFinite(price) ? price : 0);
}

function quantity(row: AnalyticsRow, key: "qty" | "return_qty") {
  const value = Number(row[key] ?? 0);
  return Number.isFinite(value) ? value : 0;
}

function displayName(value: string | null | undefined, fallback: string) {
  return value?.trim() || fallback;
}

function inRange(date: string, from: string, to: string) {
  return !!date && (!from || date >= from) && (!to || date <= to);
}

function rankMetrics(metrics: Map<string, RankedMetric>) {
  return [...metrics.values()]
    .filter((metric) => metric.value > 0)
    .sort((a, b) => b.value - a.value)
    .slice(0, 5);
}

export function buildAnalytics(data: AnalyticsData, from: string, to: string) {
  const sales = data.sales.filter((row) => inRange(rowDate(row, "sale_date"), from, to));
  const purchases = data.purchases.filter((row) =>
    inRange(rowDate(row, "purchase_date"), from, to),
  );
  const salesReturns = data.salesReturns.filter((row) =>
    inRange(rowDate(row, "created_at"), from, to),
  );
  const purchaseReturns = data.purchaseReturns.filter((row) =>
    inRange(rowDate(row, "created_at"), from, to),
  );

  const monthly = new Map<
    string,
    {
      month: string;
      sales: number;
      purchases: number;
      salesReturns: number;
      purchaseReturns: number;
    }
  >();
  const products = new Map<string, RankedMetric>();
  const customers = new Map<string, RankedMetric>();

  const monthFor = (date: string) => {
    const key = date.slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(key)) return null;
    let month = monthly.get(key);
    if (!month) {
      const [year = 0, monthNumber = 1] = key.split("-").map(Number);
      month = {
        month: new Date(year, monthNumber - 1, 1).toLocaleDateString("en-IN", {
          month: "short",
          year: "2-digit",
        }),
        sales: 0,
        purchases: 0,
        salesReturns: 0,
        purchaseReturns: 0,
      };
      monthly.set(key, month);
    }
    return month;
  };

  const addRanked = (
    metrics: Map<string, RankedMetric>,
    id: number | string | null | undefined,
    name: string | null | undefined,
    quantityChange: number,
    valueChange: number,
    fallback: string,
  ) => {
    const key = String(id ?? displayName(name, fallback));
    const metric = metrics.get(key) ?? {
      name: displayName(name, fallback),
      quantity: 0,
      value: 0,
    };
    metric.quantity += quantityChange;
    metric.value += valueChange;
    metrics.set(key, metric);
  };

  let salesValue = 0;
  let purchaseValue = 0;
  let salesReturnValue = 0;
  let purchaseReturnValue = 0;
  let salesQuantity = 0;
  let purchaseQuantity = 0;

  for (const row of sales) {
    const date = rowDate(row, "sale_date");
    const rowAmount = amount(row, "qty");
    const rowQuantity = quantity(row, "qty");
    salesValue += rowAmount;
    salesQuantity += rowQuantity;
    const month = monthFor(date);
    if (month) month.sales += rowAmount;
    addRanked(products, row.product_id, row.product?.name, rowQuantity, rowAmount, "Product");
    addRanked(customers, row.customer_id, row.customer?.name, 0, rowAmount, "Customer");
  }

  for (const row of purchases) {
    const rowAmount = amount(row, "qty");
    purchaseValue += rowAmount;
    purchaseQuantity += quantity(row, "qty");
    const month = monthFor(rowDate(row, "purchase_date"));
    if (month) month.purchases += rowAmount;
  }

  for (const row of salesReturns) {
    const rowAmount = amount(row, "return_qty");
    const rowQuantity = quantity(row, "return_qty");
    salesReturnValue += rowAmount;
    const month = monthFor(rowDate(row, "created_at"));
    if (month) month.salesReturns += rowAmount;
    addRanked(products, row.product_id, row.product?.name, -rowQuantity, -rowAmount, "Product");
    addRanked(customers, row.customer_id, row.customer?.name, 0, -rowAmount, "Customer");
  }

  for (const row of purchaseReturns) {
    const rowAmount = amount(row, "return_qty");
    purchaseReturnValue += rowAmount;
    const month = monthFor(rowDate(row, "created_at"));
    if (month) month.purchaseReturns += rowAmount;
  }

  return {
    salesValue,
    purchaseValue,
    salesReturnValue,
    purchaseReturnValue,
    netSales: salesValue - salesReturnValue,
    netPurchases: purchaseValue - purchaseReturnValue,
    salesQuantity,
    purchaseQuantity,
    salesEntries: sales.length,
    purchaseEntries: purchases.length,
    months: [...monthly.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, month]) => ({
        ...month,
        key,
        netSales: month.sales - month.salesReturns,
        netPurchases: month.purchases - month.purchaseReturns,
      })),
    topProducts: rankMetrics(products),
    topCustomers: rankMetrics(customers),
  };
}
