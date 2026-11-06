import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Boxes } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Search = { redirect?: string | undefined };

export const Route = createFileRoute("/auth")({
  validateSearch: (s: Record<string, unknown>): Search => ({
    redirect: typeof s["redirect"] === "string" ? s["redirect"] : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Sign in — Stockline" },
      { name: "description", content: "Sign in to manage inventory, production and sales." },
      { property: "og:title", content: "Sign in — Stockline" },
      { property: "og:description", content: "Sign in to manage inventory, production and sales." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

function safePath(p?: string) {
  if (!p) return "/dashboard";
  try {
    const u = new URL(p, window.location.origin);
    return u.origin === window.location.origin ? u.pathname + u.search : "/dashboard";
  } catch {
    return "/dashboard";
  }
}

function AuthPage() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const [mode, setMode] = useState<"signin" | "signup" | "forgot">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        navigate({ to: safePath(search.redirect) });
      } else if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin + "/dashboard", data: { name } },
        });
        if (error) throw error;
        if (data.session) navigate({ to: "/dashboard" });
        else toast.success("Check your email to confirm your account.");
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) throw error;
        toast.success("If that email has an account, a link to set your password is on its way.");
      }
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-screen md:grid-cols-[1.1fr_1fr]">
      <div className="relative hidden flex-col justify-between bg-sidebar p-10 text-sidebar-foreground md:flex">
        <div className="flex items-center gap-2">
          <div className="grid size-9 place-items-center rounded bg-sidebar-primary text-sidebar-primary-foreground">
            <Boxes className="size-5" />
          </div>
          <span className="font-bold tracking-wide text-sidebar-accent-foreground">STOCKLINE</span>
        </div>
        <div>
          <h1 className="max-w-md text-4xl font-bold leading-tight text-sidebar-accent-foreground">
            From raw lot to finished batch — every unit accounted for.
          </h1>
          <div className="num mt-8 grid max-w-md grid-cols-3 gap-px overflow-hidden rounded border border-sidebar-border text-xs">
            {["PURCHASE", "PRODUCE", "SELL"].map((s, i) => (
              <div key={s} className="bg-sidebar-accent p-3">
                <div className="text-sidebar-primary">0{i + 1}</div>
                <div className="mt-1 text-sidebar-accent-foreground">{s}</div>
              </div>
            ))}
          </div>
        </div>
        <p className="text-xs opacity-50">Inventory · Manufacturing · Sales</p>
      </div>
      <div className="flex items-center justify-center p-6">
        <form onSubmit={submit} className="w-full max-w-sm space-y-4">
          <div>
            <h2 className="text-2xl font-bold">
              {mode === "signin" ? "Sign in" : mode === "signup" ? "Create account" : "Set or reset password"}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {mode === "forgot"
                ? "Moved from the old system? Enter your email to verify it and choose a new password."
                : "Use your work email."}
            </p>
          </div>
          {mode === "signup" && (
            <div className="grid gap-1.5">
              <Label htmlFor="name">Name</Label>
              <Input id="name" value={name} onChange={(e) => setName(e.target.value)} required />
            </div>
          )}
          <div className="grid gap-1.5">
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
          {mode !== "forgot" && (
            <div className="grid gap-1.5">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
          )}
          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? "Please wait…" : mode === "signin" ? "Sign in" : mode === "signup" ? "Create account" : "Send link"}
          </Button>
          <div className="flex justify-between text-sm">
            {mode !== "signin" ? (
              <button type="button" className="text-muted-foreground hover:text-foreground" onClick={() => setMode("signin")}>
                Back to sign in
              </button>
            ) : (
              <button type="button" className="text-muted-foreground hover:text-foreground" onClick={() => setMode("signup")}>
                Create account
              </button>
            )}
            {mode === "signin" && (
              <button type="button" className="text-muted-foreground hover:text-foreground" onClick={() => setMode("forgot")}>
                Forgot / first time?
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
