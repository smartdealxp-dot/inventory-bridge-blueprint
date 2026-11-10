import { useQuery } from "@tanstack/react-query";
import { getStoredUser, getToken, roleFromApi } from "@/lib/api";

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
      const u = getStoredUser();
      if (!u || !getToken()) return null;
      const role = roleFromApi(u.role);
      return {
        user: u,
        profile: { name: u.name, mobile: u.mobile ?? "" },
        roles: [role] as AppRole[],
        isAdmin: role === "admin",
        canManage: role !== "user",
      };
    },
    staleTime: Infinity,
  });
}
