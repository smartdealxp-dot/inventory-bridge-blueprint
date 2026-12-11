import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { PageHeader, Panel } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ROLE_LABEL, useMe, type AppRole } from "@/hooks/use-me";
import { rowsOf } from "@/lib/db";
import { pageHead } from "@/lib/meta";
import { createManagedUser } from "@/lib/users.functions";
import { MIN_USER_PASSWORD_LENGTH, type NewUserInput } from "@/lib/user-validation";

export const Route = createFileRoute("/_authenticated/users")({
  head: () => pageHead("Users", "People who can sign in and their roles."),
  component: Users,
});

async function load() {
  const [profiles, roles] = await Promise.all([
    rowsOf("profiles", "*", (q) => q.order("created_at", { ascending: false })),
    rowsOf("user_roles"),
  ]);
  return profiles.map((p) => ({
    ...p,
    roles: roles.filter((r) => r.user_id === p.id).map((r) => ROLE_LABEL[r.role as AppRole]),
  }));
}

function Users() {
  const qc = useQueryClient();
  const me = useMe();
  const d = useQuery({ queryKey: ["users"], queryFn: load });
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<NewUserInput>({
    name: "",
    email: "",
    mobile: "",
    password: "",
    role: "user",
  });
  const create = useMutation({
    mutationFn: () => createManagedUser({ data: values }),
    onSuccess: async (user) => {
      await qc.invalidateQueries({ queryKey: ["users"] });
      toast.success(`Account created for ${user.email}`);
      setOpen(false);
      setValues({ name: "", email: "", mobile: "", password: "", role: "user" });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  if (!me.data?.isAdmin)
    return (
      <Panel className="p-8 text-center text-sm text-muted-foreground">
        Only admins can manage user accounts.
      </Panel>
    );

  return (
    <>
      <PageHeader
        title="Users"
        description="Create sign-in accounts and assign one of the roles currently supported by the system."
        actions={
          <Button
            variant="accent"
            onClick={() => {
              setValues({ name: "", email: "", mobile: "", password: "", role: "user" });
              setOpen(true);
            }}
          >
            <Plus className="size-4" /> Add user
          </Button>
        }
      />
      <p className="mb-3 text-xs text-muted-foreground">
        Executive: Warehouse only. User: read-only Warehouse, Production, Products and Purchases.
        Store Manager: manage operational modules; Users, Business settings and TallyPrime stay
        Admin-only. Admins have full access.
      </p>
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
                <td colSpan={4} className="px-3 py-8 text-center text-muted-foreground">
                  Loading…
                </td>
              </tr>
            )}
            {d.error && (
              <tr>
                <td colSpan={4} className="px-3 py-8 text-center text-destructive">
                  {(d.error as Error).message}
                </td>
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
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Create user account</DialogTitle>
          </DialogHeader>
          <form
            className="grid gap-4 sm:grid-cols-2"
            onSubmit={(event) => {
              event.preventDefault();
              create.mutate();
            }}
          >
            <div className="grid gap-1.5">
              <Label htmlFor="new-user-name">Name</Label>
              <Input
                id="new-user-name"
                autoComplete="name"
                value={values.name}
                onChange={(event) =>
                  setValues((current) => ({ ...current, name: event.target.value }))
                }
                required
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="new-user-mobile">Mobile (optional)</Label>
              <Input
                id="new-user-mobile"
                type="tel"
                autoComplete="tel"
                value={values.mobile}
                onChange={(event) =>
                  setValues((current) => ({ ...current, mobile: event.target.value }))
                }
              />
            </div>
            <div className="grid gap-1.5 sm:col-span-2">
              <Label htmlFor="new-user-email">Email / sign-in ID</Label>
              <Input
                id="new-user-email"
                type="email"
                autoComplete="email"
                value={values.email}
                onChange={(event) =>
                  setValues((current) => ({ ...current, email: event.target.value }))
                }
                required
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="new-user-password">Initial password</Label>
              <Input
                id="new-user-password"
                type="password"
                autoComplete="new-password"
                minLength={MIN_USER_PASSWORD_LENGTH}
                value={values.password}
                onChange={(event) =>
                  setValues((current) => ({ ...current, password: event.target.value }))
                }
                required
              />
              <span className="text-xs text-muted-foreground">
                At least {MIN_USER_PASSWORD_LENGTH} characters; longer passwords are accepted.
              </span>
            </div>
            <div className="grid content-start gap-1.5">
              <Label htmlFor="new-user-role">Role</Label>
              <Select
                value={values.role}
                onValueChange={(role: AppRole) => setValues((current) => ({ ...current, role }))}
              >
                <SelectTrigger id="new-user-role">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(ROLE_LABEL) as AppRole[]).map((role) => (
                    <SelectItem key={role} value={role}>
                      {ROLE_LABEL[role]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <DialogFooter className="sm:col-span-2">
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={create.isPending}>
                {create.isPending ? "Creating…" : "Create account"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
