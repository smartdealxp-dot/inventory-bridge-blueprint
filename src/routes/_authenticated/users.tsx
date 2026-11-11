import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { PageHeader, Panel } from "@/components/app-shell";
import { ROLE_LABEL, type AppRole } from "@/hooks/use-me";
import { rowsOf } from "@/lib/db";
import { pageHead } from "@/lib/meta";

export const Route = createFileRoute("/_authenticated/users")({
  head: () => pageHead("Users", "People who can sign in and their roles."),
  component: Users,
});

async function load() {
  const [profiles, roles] = await Promise.all([rowsOf("profiles", "*", (q) => q.order("created_at")), rowsOf("user_roles")]);
  return profiles.map((p) => ({
    ...p,
    roles: roles.filter((r) => r.user_id === p.id).map((r) => ROLE_LABEL[r.role as AppRole]),
  }));
}

function Users() {
  const d = useQuery({ queryKey: ["users"], queryFn: load });
  return (
    <>
      <PageHeader title="Users" description="Everyone with a sign-in and their role." />
      <Panel className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b bg-muted/60 text-left text-xs uppercase tracking-wide text-muted-foreground">
              <th className="px-3 py-2 font-medium">Name</th>
              <th className="px-3 py-2 font-medium">Email</th>
              <th className="px-3 py-2 font-medium">Mobile</th>
              <th className="px-3 py-2 font-medium">Role</th>
            </tr>
          </thead>
          <tbody>
            {d.isLoading && (
              <tr>
                <td colSpan={4} className="px-3 py-8 text-center text-muted-foreground">Loading…</td>
              </tr>
            )}
            {d.error && (
              <tr>
                <td colSpan={4} className="px-3 py-8 text-center text-destructive">{(d.error as Error).message}</td>
              </tr>
            )}
            {(d.data ?? []).map((u) => (
              <tr key={u.id} className="border-b last:border-0">
                <td className="px-3 py-2 font-medium">{u.name ?? "—"}</td>
                <td className="px-3 py-2">{u.email}</td>
                <td className="px-3 py-2">{u.mobile ?? "—"}</td>
                <td className="px-3 py-2">{u.roles.join(", ") || "No role"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>
    </>
  );
}
