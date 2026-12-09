export type AppRole = "admin" | "store_manager" | "user" | "executive";

const EXECUTIVE_PATHS = new Set(["/warehouse", "/reports", "/account"]);

export function isExecutiveOnly(roles: AppRole[]) {
  return (
    roles.includes("executive") &&
    !roles.some((role) => role === "admin" || role === "store_manager")
  );
}

export function canAccessPath(roles: AppRole[], pathname: string) {
  if (!isExecutiveOnly(roles)) return true;
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  return EXECUTIVE_PATHS.has(normalized);
}
