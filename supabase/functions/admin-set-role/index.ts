import { handleOptions, jsonResponse } from "../_shared/cors.ts";
import { errorMessage, errorStatus, requireSuperAdmin } from "../_shared/supabase.ts";

Deno.serve(async (req) => {
  const options = handleOptions(req);
  if (options) return options;

  try {
    const { user, admin } = await requireSuperAdmin(req);
    const { userId, role } = await req.json();
    if (!userId || !["member", "super_admin"].includes(role)) {
      return jsonResponse({ error: "userId and a valid role are required" }, 400);
    }
    if (userId === user.id && role !== "super_admin") {
      return jsonResponse({ error: "You cannot remove your own super admin role" }, 400);
    }

    const { data: before } = await admin.from("profiles").select("*").eq("id", userId).maybeSingle();
    const { data: profile, error } = await admin
      .from("profiles")
      .update({ role })
      .eq("id", userId)
      .select("*")
      .single();
    if (error) throw error;

    await admin.from("admin_audit").insert({
      actor_id: user.id,
      action: "SET_ROLE",
      target_table: "profiles",
      target_id: userId,
      before,
      after: profile,
    });

    return jsonResponse({ profile });
  } catch (error) {
    return jsonResponse({ error: errorMessage(error) }, errorStatus(error));
  }
});
