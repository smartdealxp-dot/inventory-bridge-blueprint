import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { parseNewUserInput } from "@/lib/user-validation";

export const createManagedUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(parseNewUserInput)
  .handler(async ({ data, context }) => {
    const { data: adminRole, error: roleCheckError } = await context.supabase
      .from("user_roles")
      .select("user_id")
      .eq("user_id", context.userId)
      .eq("role", "admin")
      .maybeSingle();

    if (roleCheckError) throw new Error(`Could not verify admin access: ${roleCheckError.message}`);
    if (!adminRole) throw new Error("Only an admin can create user accounts.");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: created, error: createError } = await supabaseAdmin.auth.admin.createUser({
      email: data.email,
      password: data.password,
      email_confirm: true,
      user_metadata: { name: data.name },
    });

    if (createError) {
      if (
        createError.code === "email_exists" ||
        /already registered|email.*already exists/i.test(createError.message)
      ) {
        throw new Error("An account with this email already exists. Use a different email.");
      }
      throw new Error(createError.message);
    }
    if (!created.user) throw new Error("Supabase did not return the created user.");

    try {
      const { error: profileError } = await supabaseAdmin.from("profiles").upsert(
        {
          id: created.user.id,
          name: data.name,
          email: data.email,
          mobile: data.mobile || null,
        },
        { onConflict: "id" },
      );
      if (profileError) throw new Error(profileError.message);

      const { error: clearRolesError } = await supabaseAdmin
        .from("user_roles")
        .delete()
        .eq("user_id", created.user.id);
      if (clearRolesError) throw new Error(clearRolesError.message);

      const { error: assignedRoleError } = await supabaseAdmin
        .from("user_roles")
        .insert({ user_id: created.user.id, role: data.role });
      if (assignedRoleError) throw new Error(assignedRoleError.message);
    } catch (error) {
      const reason = error instanceof Error ? error.message : "Account setup failed.";
      const { error: cleanupError } = await supabaseAdmin.auth.admin.deleteUser(created.user.id);
      if (cleanupError)
        throw new Error(
          `${reason} The new account could not be rolled back: ${cleanupError.message}`,
        );
      throw new Error(reason);
    }

    return {
      id: created.user.id,
      name: data.name,
      email: data.email,
      role: data.role,
    };
  });
