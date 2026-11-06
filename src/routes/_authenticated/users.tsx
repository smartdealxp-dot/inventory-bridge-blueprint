/* eslint-disable @typescript-eslint/no-explicit-any */
import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { UserPlus } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader, Panel } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ROLE_LABEL, useMe, type AppRole } from "@/hooks/use-me";
import { inviteUser, setUserRole } from "@/lib/users.functions";
import { pageHead } from "@/lib/meta";

export const Route = createFileRoute("/_authenticated/users")({
  head: () => pageHead("Users", "Invite team members and manage their roles."),
  component: UsersPage,
});

function UsersPage() {
  const me = useMe();
  const qc = useQueryClient();
  const setRole = useServerFn(setUserRole);
  const invite = useServerFn(inviteUser);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ email: "", name: "", role: "user" as AppRole });

  const data = useQuery({
    queryKey: ["users"],
    queryFn: async () => {
      const [p, r, d] = await Promise.all([
        supabase.from("profiles").select("*").order("created_at"),
        supabase.from("user_roles").select("user_id, role"),
        supabase.from("departments").select("id, name").order("name"),
      ]);
      if (p.error) throw p.error;
      return { profiles: p.data ?? [], roles: r.data ?? [], departments: d.data ?? [] };
    },
  });

  const roleChange = useMutation({
    mutationFn: (v: { userId: string; role: AppRole }) => setRole({ data: v }),
    onSuccess: () => {
      toast.success("Role updated");
      qc.invalidateQueries({ queryKey: ["users"] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  const updateProfile = useMutation({
    mutationFn: async (v: { id: string; patch: any }) => {
      const { error } = await supabase.from("profiles").update(v.patch).eq("id", v.id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["users"] }),
    onError: (e: any) => toast.error(e.message),
  });

  const sendInvite = useMutation({
    mutationFn: () => invite({ data: { ...form, redirectTo: `${window.location.origin}/reset-password` } }),
    onSuccess: () => {
      toast.success(`Invitation sent to ${form.email}`);
      setOpen(false);
      setForm({ email: "", name: "", role: "user" });
      qc.invalidateQueries({ queryKey: ["users"] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  if (me.data && !me.data.isAdmin) {
    return <Panel className="p-8 text-center text-muted-foreground">Only admins can manage users.</Panel>;
  }

  return (
    <>
      <PageHeader
        title="Users"
        description="Invited people get an email to verify their address and choose a password."
        actions={
          <Button variant="accent" onClick={() => setOpen(true)}>
            <UserPlus className="size-4" /> Invite user
          </Button>
        }
      />
      <Panel>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b bg-muted/60 text-left text-xs uppercase tracking-wide text-muted-foreground">
              <th className="px-3 py-2">Name</th>
              <th className="px-3 py-2">Email</th>
              <th className="px-3 py-2">Mobile</th>
              <th className="px-3 py-2">Department</th>
              <th className="px-3 py-2">Role</th>
              <th className="px-3 py-2">Active</th>
            </tr>
          </thead>
          <tbody>
            {(data.data?.profiles ?? []).map((p: any) => {
              const role = (data.data?.roles.find((r) => r.user_id === p.id)?.role ?? "") as AppRole | "";
              return (
                <tr key={p.id} className="border-b last:border-0">
                  <td className="px-3 py-2 font-medium">{p.name}</td>
                  <td className="px-3 py-2">{p.email}</td>
                  <td className="px-3 py-2">{p.mobile ?? "—"}</td>
                  <td className="px-3 py-2">
                    <Select
                      value={p.department_id ? String(p.department_id) : ""}
                      onValueChange={(v) => updateProfile.mutate({ id: p.id, patch: { department_id: Number(v) } })}
                    >
                      <SelectTrigger className="h-8 w-40">
                        <SelectValue placeholder="—" />
                      </SelectTrigger>
                      <SelectContent>
                        {(data.data?.departments ?? []).map((d) => (
                          <SelectItem key={d.id} value={String(d.id)}>
                            {d.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </td>
                  <td className="px-3 py-2">
                    <Select value={role} onValueChange={(v) => roleChange.mutate({ userId: p.id, role: v as AppRole })}>
                      <SelectTrigger className="h-8 w-40">
                        <SelectValue placeholder="No role" />
                      </SelectTrigger>
                      <SelectContent>
                        {(Object.keys(ROLE_LABEL) as AppRole[]).map((r) => (
                          <SelectItem key={r} value={r}>
                            {ROLE_LABEL[r]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </td>
                  <td className="px-3 py-2">
                    <Switch
                      checked={p.status}
                      onCheckedChange={(c) => updateProfile.mutate({ id: p.id, patch: { status: c } })}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Panel>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Invite user</DialogTitle>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              sendInvite.mutate();
            }}
          >
            <div className="grid gap-1.5">
              <Label htmlFor="iname">Name</Label>
              <Input id="iname" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="iemail">Email</Label>
              <Input
                id="iemail"
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </div>
            <div className="grid gap-1.5">
              <Label>Role</Label>
              <Select value={form.role} onValueChange={(v) => setForm({ ...form, role: v as AppRole })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(ROLE_LABEL) as AppRole[]).map((r) => (
                    <SelectItem key={r} value={r}>
                      {ROLE_LABEL[r]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <DialogFooter>
              <Button type="submit" disabled={sendInvite.isPending}>
                {sendInvite.isPending ? "Sending…" : "Send invitation"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
