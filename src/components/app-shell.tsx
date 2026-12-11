import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, Navigate, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import {
  BarChart3,
  Boxes,
  Factory,
  FileSpreadsheet,
  LayoutDashboard,
  LogOut,
  Package,
  RotateCcw,
  ShoppingCart,
  Truck,
  Undo2,
  UserCog,
  Users,
  Receipt,
  ScanBarcode,
  Barcode,
  FileText,
  Building2,
  Warehouse,
  WifiOff,
  Calculator,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { ROLE_LABEL, useMe, type AppRole } from "@/hooks/use-me";
import { toast } from "sonner";
import { isElectronDesktop, retryFailedTallyRecords } from "@/lib/tally-sync";
import { canAccessPath } from "@/lib/access";

type NavItem = { to: string; label: string; icon: typeof Boxes; roles?: AppRole[] };
const ALL: AppRole[] = ["admin", "store_manager", "user"];
const VIEW_OPERATIONS: AppRole[] = ["admin", "store_manager", "user"];
const MGR: AppRole[] = ["admin", "store_manager"];
const WAREHOUSE: AppRole[] = [...VIEW_OPERATIONS, "executive"];

const NAV: { section: string; items: NavItem[] }[] = [
  {
    section: "Overview",
    items: [{ to: "/dashboard", label: "Dashboard", icon: LayoutDashboard, roles: ALL }],
  },
  {
    section: "Masters",
    items: [
      { to: "/products", label: "Products", icon: Package, roles: VIEW_OPERATIONS },
      { to: "/suppliers", label: "Suppliers", icon: Truck, roles: MGR },
      { to: "/customers", label: "Customers", icon: Users, roles: MGR },
    ],
  },
  {
    section: "Movements",
    items: [
      { to: "/purchases", label: "Purchases", icon: ShoppingCart, roles: VIEW_OPERATIONS },
      { to: "/purchase-returns", label: "Purchase returns", icon: Undo2, roles: MGR },
      { to: "/warehouse", label: "Warehouse stock", icon: Warehouse, roles: WAREHOUSE },
      { to: "/production", label: "Production", icon: Factory, roles: VIEW_OPERATIONS },
      { to: "/sales", label: "Sales", icon: Receipt, roles: MGR },
      { to: "/sales-returns", label: "Sales returns", icon: RotateCcw, roles: MGR },
    ],
  },
  {
    section: "Billing & barcode",
    items: [
      { to: "/invoices", label: "Invoices", icon: FileText, roles: ALL },
      { to: "/scan", label: "Barcode stock", icon: ScanBarcode, roles: MGR },
      { to: "/barcodes", label: "Barcode labels", icon: Barcode, roles: MGR },
    ],
  },
  {
    section: "Insight",
    items: [
      { to: "/reports", label: "Reports", icon: FileSpreadsheet, roles: [...ALL, "executive"] },
      { to: "/analysis", label: "Analysis", icon: BarChart3, roles: ALL },
    ],
  },
  {
    section: "Admin",
    items: [
      { to: "/business", label: "Business details", icon: Building2, roles: ["admin"] },
      { to: "/users", label: "Users", icon: UserCog, roles: ["admin"] },
      { to: "/tally", label: "TallyPrime sync", icon: Calculator, roles: ["admin"] },
    ],
  },
];

export function AppShell({ children }: { children: ReactNode }) {
  const me = useMe();
  const roles = me.data?.roles ?? [];
  const qc = useQueryClient();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const [online, setOnline] = useState(typeof navigator === "undefined" ? true : navigator.onLine);
  const retriedTally = useRef(false);

  useEffect(() => {
    const sync = () => setOnline(navigator.onLine);
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);

  useEffect(() => {
    if (!me.data?.canManage || retriedTally.current || !isElectronDesktop()) return;
    retriedTally.current = true;
    void retryFailedTallyRecords(5)
      .then(({ attempted, failures }) => {
        if (failures.length) {
          toast.error(
            `${failures.length} of ${attempted} pending Tally syncs still need attention.`,
          );
        }
      })
      .catch((error: unknown) => {
        toast.error(
          error instanceof Error ? error.message : "Could not retry pending Tally syncs.",
        );
      });
  }, [me.data?.canManage]);

  async function signOut() {
    await qc.cancelQueries();
    const { error } = await supabase.auth.signOut();
    if (error) {
      toast.error(error.message);
      return;
    }
    qc.clear();
    navigate({ to: "/auth", replace: true });
  }

  if (me.data && !canAccessPath(roles, pathname)) {
    return <Navigate to="/warehouse" replace />;
  }

  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col bg-sidebar text-sidebar-foreground md:flex">
        <div className="flex items-center gap-2 px-5 py-5">
          <div className="grid size-8 place-items-center rounded bg-sidebar-primary text-sidebar-primary-foreground">
            <Boxes className="size-4" />
          </div>
          <div>
            <div className="text-sm font-bold tracking-wide text-sidebar-accent-foreground">
              STOCKLINE
            </div>
            <div className="text-[10px] uppercase tracking-[0.2em] opacity-60">Inventory</div>
          </div>
        </div>
        <nav className="flex-1 overflow-y-auto px-3 pb-4">
          {NAV.map((sec) => {
            const items = sec.items.filter(
              (i) => !i.roles || i.roles.some((r) => roles.includes(r)),
            );
            if (!items.length) return null;
            return (
              <div key={sec.section} className="mt-4">
                <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-[0.18em] opacity-50">
                  {sec.section}
                </div>
                {items.map((i) => (
                  <Link
                    key={i.to}
                    to={i.to}
                    className="flex items-center gap-2.5 rounded px-2 py-1.5 text-sm transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                    activeProps={{
                      className:
                        "bg-sidebar-accent text-sidebar-accent-foreground shadow-[inset_2px_0_0_var(--sidebar-primary)]",
                    }}
                  >
                    <i.icon className="size-4 opacity-80" />
                    {i.label}
                  </Link>
                ))}
              </div>
            );
          })}
        </nav>
        <div className="border-t border-sidebar-border p-3">
          {canAccessPath(roles, "/account") ? (
            <Link to="/account" className="block rounded px-2 py-1.5 hover:bg-sidebar-accent">
              <div className="truncate text-sm text-sidebar-accent-foreground">
                {me.data?.user.name ?? me.data?.user.email}
              </div>
              <div className="text-xs opacity-60">
                {roles.map((r) => ROLE_LABEL[r]).join(", ") || "No role yet"}
              </div>
            </Link>
          ) : (
            <div className="rounded px-2 py-1.5">
              <div className="truncate text-sm text-sidebar-accent-foreground">
                {me.data?.user.name ?? me.data?.user.email}
              </div>
              <div className="text-xs opacity-60">{roles.map((r) => ROLE_LABEL[r]).join(", ")}</div>
            </div>
          )}
          <button
            onClick={signOut}
            className="mt-1 flex w-full items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-sidebar-accent"
          >
            <LogOut className="size-4" /> Sign out
          </button>
        </div>
      </aside>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between border-b bg-sidebar px-4 py-3 text-sidebar-foreground md:hidden">
          <span className="font-bold text-sidebar-accent-foreground">STOCKLINE</span>
          <div className="flex items-center gap-2">
            <MobileNav roles={roles} />
            <button
              onClick={signOut}
              className="flex items-center gap-1 rounded bg-sidebar-accent px-2 py-1 text-sm text-sidebar-accent-foreground"
            >
              <LogOut className="size-4" /> Sign out
            </button>
          </div>
        </div>
        <main className="mx-auto max-w-7xl px-4 py-6 md:px-8 md:py-8">
          {!online && (
            <div className="mb-4 flex items-center gap-2 rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-sm text-warning-foreground">
              <WifiOff className="size-4 shrink-0" />
              <span>
                You are offline. The app shell is available, but login and data features need an
                internet connection.
              </span>
            </div>
          )}
          {me.data && roles.length === 0 ? (
            <Panel className="p-8 text-center">
              <h2 className="text-lg font-semibold">Waiting for access</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Your account is ready, but an admin needs to assign you a role.
              </p>
            </Panel>
          ) : (
            children
          )}
        </main>
      </div>
    </div>
  );
}

function MobileNav({ roles }: { roles: AppRole[] }) {
  const items = NAV.flatMap((s) => s.items).filter(
    (i) => !i.roles || i.roles.some((r) => roles.includes(r)),
  );
  const navigate = useNavigate();
  return (
    <select
      className="rounded bg-sidebar-accent px-2 py-1 text-sm text-sidebar-accent-foreground"
      onChange={(e) => navigate({ to: e.target.value })}
      defaultValue=""
    >
      <option value="" disabled>
        Menu
      </option>
      {items.map((i) => (
        <option key={i.to} value={i.to}>
          {i.label}
        </option>
      ))}
      {canAccessPath(roles, "/account") && <option value="/account">Account</option>}
    </select>
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      <div className="flex gap-2">{actions}</div>
    </div>
  );
}

export function Panel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-md border bg-card shadow-panel ${className}`}>{children}</div>;
}

export function Stat({
  label,
  value,
  tone,
}: {
  label: string;
  value: ReactNode;
  tone?: "accent" | "success" | "warning";
}) {
  const bar =
    tone === "success"
      ? "bg-success"
      : tone === "warning"
        ? "bg-warning"
        : tone === "accent"
          ? "bg-accent"
          : "bg-primary";
  return (
    <Panel className="relative overflow-hidden p-4">
      <span className={`absolute inset-y-0 left-0 w-1 ${bar}`} />
      <div className="text-xs uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className="num mt-1 text-2xl font-semibold">{value}</div>
    </Panel>
  );
}
