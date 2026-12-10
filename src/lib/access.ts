export type AppRole = "admin" | "store_manager" | "user" | "executive";

const USER_PATHS = new Set([
  "/account",
  "/analysis",
  "/dashboard",
  "/invoices",
  "/products",
  "/production",
  "/purchases",
  "/reports",
  "/warehouse",
]);
const REPORT_PATHS = new Set(["/reports"]);
const MANAGER_ADMIN_PATHS = new Set(["/business", "/tally", "/users"]);

function matchesPath(paths: Set<string>, pathname: string) {
  return [...paths].some((path) => pathname === path || pathname.startsWith(`${path}/`));
}

export function isExecutiveOnly(roles: AppRole[]) {
  return (
    roles.includes("executive") &&
    !roles.some((role) => role === "admin" || role === "store_manager")
  );
}

export function canAccessPath(roles: AppRole[], pathname: string) {
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  if (!roles.length || roles.includes("admin")) return true;
  if (roles.includes("executive") && matchesPath(REPORT_PATHS, normalized)) return true;
  if (isExecutiveOnly(roles)) return normalized === "/warehouse";
  if (roles.includes("store_manager")) return !matchesPath(MANAGER_ADMIN_PATHS, normalized);
  if (roles.includes("user")) return matchesPath(USER_PATHS, normalized);
  return false;
}
