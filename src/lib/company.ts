import { supabase } from "@/integrations/supabase/client";
import { must } from "@/lib/db";

export const companyQuery = {
  queryKey: ["company"],
  queryFn: async () => must(await supabase.from("company_settings").select("*").eq("id", 1).maybeSingle()),
};
