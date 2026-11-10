import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";
import { PageHeader, Panel } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useMe } from "@/hooks/use-me";
import { api } from "@/lib/api";
import { pageHead } from "@/lib/meta";

export const Route = createFileRoute("/_authenticated/account")({
  head: () => pageHead("Account", "Change your password."),
  component: Account,
});

function Account() {
  const me = useMe();
  const [current, setCurrent] = useState("");
  const [pw, setPw] = useState("");

  async function changePw(e: React.FormEvent) {
    e.preventDefault();
    if (!me.data) return;
    try {
      await api(`/auth/password/${me.data.user.id}`, {
        method: "POST",
        body: { currentPassword: current, newPassword: pw },
      });
      toast.success("Password changed");
      setPw("");
      setCurrent("");
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  return (
    <>
      <PageHeader title="Account" description={me.data?.user.email ?? ""} />
      <Panel className="max-w-md p-5">
        <form onSubmit={changePw} className="space-y-4">
          <h2 className="font-semibold">Change password</h2>
          <div className="grid gap-1.5">
            <Label htmlFor="c">Current password</Label>
            <Input id="c" type="password" value={current} onChange={(e) => setCurrent(e.target.value)} required />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="p">New password</Label>
            <Input id="p" type="password" minLength={6} value={pw} onChange={(e) => setPw(e.target.value)} required />
          </div>
          <Button type="submit">Update password</Button>
        </form>
      </Panel>
    </>
  );
}
