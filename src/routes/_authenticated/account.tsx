import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { PageHeader, Panel } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useMe } from "@/hooks/use-me";
import { supabase } from "@/integrations/supabase/client";
import { pageHead } from "@/lib/meta";

export const Route = createFileRoute("/_authenticated/account")({
  head: () => pageHead("Account", "Your profile and password."),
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
    if (me.data) {
      setName(me.data.profile.name);
      setMobile(me.data.profile.mobile);
    }
  }, [me.data]);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!me.data) return;
    const { error } = await supabase.from("profiles").update({ name, mobile }).eq("id", me.data.user.id);
    if (error) { toast.error(error.message); return; }
    toast.success("Profile saved");
    qc.invalidateQueries({ queryKey: ["me"] });
  }

  async function changePw(e: React.FormEvent) {
    e.preventDefault();
    if (!me.data) return;
    const check = await supabase.auth.signInWithPassword({ email: me.data.user.email, password: current });
    if (check.error) { toast.error("Current password is wrong"); return; }
    const { error } = await supabase.auth.updateUser({ password: pw, current_password: current } as { password: string });
    if (error) { toast.error(error.message); return; }
    toast.success("Password changed");
    setPw("");
    setCurrent("");
  }

  return (
    <>
      <PageHeader title="Account" description={me.data?.user.email ?? ""} />
      <div className="grid max-w-3xl gap-6 md:grid-cols-2">
        <Panel className="p-5">
          <form onSubmit={saveProfile} className="space-y-4">
            <h2 className="font-semibold">Profile</h2>
            <div className="grid gap-1.5">
              <Label htmlFor="n">Name</Label>
              <Input id="n" value={name} onChange={(e) => setName(e.target.value)} required />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="m">Mobile</Label>
              <Input id="m" value={mobile} onChange={(e) => setMobile(e.target.value)} />
            </div>
            <Button type="submit">Save profile</Button>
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
              <Input id="p" type="password" minLength={8} value={pw} onChange={(e) => setPw(e.target.value)} required />
            </div>
            <Button type="submit">Update password</Button>
          </form>
        </Panel>
      </div>
    </>
  );
}
