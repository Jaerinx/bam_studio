import { handleOptions, jsonResponse } from "../_shared/cors.ts";
import { errorMessage, errorStatus, requireSuperAdmin } from "../_shared/supabase.ts";
import { allowDevSkipTtlock, deletePasscode, ttlockConfigured, ttlockGatewayEnabled } from "../_shared/ttlock.ts";
import { vietnamDateString } from "../_shared/time.ts";

Deno.serve(async (req) => {
  const options = handleOptions(req);
  if (options) return options;

  try {
    const { user, admin } = await requireSuperAdmin(req);
    const body = await req.json();
    if (!body.id) return jsonResponse({ error: "id is required" }, 400);
    if (!body.confirm) return jsonResponse({ error: "Delete confirmation is required" }, 400);

    const { data: current, error: loadError } = await admin
      .from("lock_codes")
      .select("*")
      .eq("id", body.id)
      .maybeSingle();
    if (loadError) throw loadError;
    if (!current || current.status !== "active") {
      return jsonResponse({ error: "Code not found" }, 404);
    }

    if (current.ttlock_pwd_id && ttlockConfigured() && ttlockGatewayEnabled()) {
      await deletePasscode(current.ttlock_pwd_id);
    } else if (current.ttlock_pwd_id && !ttlockConfigured() && !allowDevSkipTtlock()) {
      return jsonResponse({ error: "TTLock credentials are not configured" }, 500);
    }

    const { data: row, error } = await admin
      .from("lock_codes")
      .update({ status: "deleted", is_today_code: false })
      .eq("id", current.id)
      .select("*")
      .single();
    if (error) throw error;

    if (current.is_today_code) {
      await admin
        .from("daily_codes")
        .update({ status: "deleted" })
        .eq("service_date", vietnamDateString());
    }

    await admin.from("admin_audit").insert({
      actor_id: user.id,
      action: "DELETE",
      target_table: "lock_codes",
      target_id: String(current.id),
      before: current,
      after: row,
    });

    return jsonResponse({ code: row });
  } catch (error) {
    return jsonResponse({ error: errorMessage(error) }, errorStatus(error));
  }
});
