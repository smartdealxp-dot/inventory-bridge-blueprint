import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type AppRole = "admin" | "store_manager" | "user";

export const ROLE_LABEL: Record<AppRole, string> = {
  admin: "Admin",
  store_manager: "Store manager",
  user: "User",
};

export function useMe() {
  return useQuery({
    queryKey: ["me"],
    queryFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) return null;
      const [{ data: roles }, { data: profile }] = await Promise.all([
        supabase.from("user_roles").select("role").eq("user_id", u.user.id),
        supabase.from("profiles").select("*").eq("id", u.user.id).maybeSingle(),
      ]);
      const list = (roles ?? []).map((r) => r.role as AppRole);
      return {
        user: u.user,
        profile,
        roles: list,
        isAdmin: list.includes("admin"),
        canManage: list.includes("admin") || list.includes("store_manager"),
      };
    },
    staleTime: 60_000,
  });
}
