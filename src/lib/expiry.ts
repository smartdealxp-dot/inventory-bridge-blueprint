export type ExpiryStatus = "expired" | "soon" | null;

export function expiryStatus(date: string | null | undefined, today = new Date()): ExpiryStatus {
  if (!date) return null;

  const [year, month, day] = date.slice(0, 10).split("-").map(Number);
  if (!year || !month || !day) return null;
  const expiry = new Date(year, month - 1, day);
  if (expiry.getFullYear() !== year || expiry.getMonth() !== month - 1 || expiry.getDate() !== day)
    return null;

  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const daysUntilExpiry = Math.round((expiry.getTime() - todayStart.getTime()) / 86_400_000);
  if (daysUntilExpiry < 0) return "expired";
  if (daysUntilExpiry <= 30) return "soon";
  return null;
}
