import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader, Panel } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useMe } from "@/hooks/use-me";
import { pageHead } from "@/lib/meta";

export const Route = createFileRoute("/_authenticated/account")({
  head: () => pageHead("Account", "Update your profile and password."),
  component: Account,
});

function Account() {
  const me = useMe();
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [mobile, setMobile] = useState("");
  const [current, setCurrent] = useState("");
  const [pw, setPw] = useState("");

  useEffect(() => {
    setName(me.data?.profile?.name ?? "");
    setMobile(me.data?.profile?.mobile ?? "");
  }, [me.data]);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!me.data) return undefined;
    const { error } = await supabase.from("profiles").update({ name, mobile }).eq("id", me.data.user.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Profile saved");
    qc.invalidateQueries({ queryKey: ["me"] });
  }

  async function changePw(e: React.FormEvent) {
    e.preventDefault();
    const { error } = await supabase.auth.updateUser({ password: pw, current_password: current } as never);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Password changed");
    setPw("");
    setCurrent("");
  }

  return (
    <>
      <PageHeader title="Account" description={me.data?.user.email ?? ""} />
      <div className="grid gap-6 md:grid-cols-2">
        <Panel className="p-5">
          <form onSubmit={saveProfile} className="space-y-4">
            <h2 className="font-semibold">Profile</h2>
            <div className="grid gap-1.5">
              <Label htmlFor="n">Name</Label>
              <Input id="n" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="m">Mobile</Label>
              <Input id="m" value={mobile} onChange={(e) => setMobile(e.target.value)} />
            </div>
            <Button type="submit">Save</Button>
          </form>
        </Panel>
        <Panel className="p-5">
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
      </div>
    </>
  );
}
