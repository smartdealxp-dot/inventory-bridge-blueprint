import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { canAccessPath, type AppRole } from "@/lib/access";

export type { AppRole } from "@/lib/access";

export const ROLE_LABEL: Record<AppRole, string> = {
  admin: "Admin",
  store_manager: "Store manager",
  user: "User",
  executive: "Executive",
};

export function useMe() {
  return useQuery({
    queryKey: ["me"],
    queryFn: async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return null;
      const [p, r] = await Promise.all([
        supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
        supabase.from("user_roles").select("role").eq("user_id", user.id),
      ]);
      const roles = (r.data ?? []).map((x) => x.role as AppRole);
      return {
        user: { id: user.id, email: user.email ?? "", name: p.data?.name || user.email || "" },
        profile: { name: p.data?.name ?? "", mobile: p.data?.mobile ?? "" },
        roles,
        isAdmin: roles.includes("admin"),
        canManage: roles.some((x) => x === "admin" || x === "store_manager"),
        canWarehouse: roles.length > 0 && canAccessPath(roles, "/warehouse"),
      };
    },
    staleTime: 60_000,
  });
}
