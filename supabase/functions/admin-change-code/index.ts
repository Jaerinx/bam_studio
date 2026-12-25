import { handleOptions, jsonResponse } from "../_shared/cors.ts";
import { errorMessage, errorStatus, requireSuperAdmin } from "../_shared/supabase.ts";
import { allowDevSkipTtlock, changePasscode, ttlockConfigured, ttlockGatewayEnabled } from "../_shared/ttlock.ts";
import { vietnamDateString } from "../_shared/time.ts";

Deno.serve(async (req) => {
  const options = handleOptions(req);
  if (options) return options;

  try {
    const { user, admin } = await requireSuperAdmin(req);
    const body = await req.json();
    if (!body.id) return jsonResponse({ error: "id is required" }, 400);

    const { data: current, error: loadError } = await admin
      .from("lock_codes")
      .select("*")
      .eq("id", body.id)
      .maybeSingle();
    if (loadError) throw loadError;
    if (!current || current.status !== "active") {
      return jsonResponse({ error: "Code not found" }, 404);
    }

    const nextPasscode = body.passcode ? String(body.passcode).trim() : current.passcode;
    if (!/^\d{4,9}$/.test(nextPasscode)) {
      return jsonResponse({ error: "Passcode must be 4 to 9 digits" }, 400);
    }
    const start = body.validFrom ? new Date(body.validFrom) : current.valid_from ? new Date(current.valid_from) : undefined;
    const end = body.validTo ? new Date(body.validTo) : current.valid_to ? new Date(current.valid_to) : undefined;

    if (current.ttlock_pwd_id && ttlockConfigured() && ttlockGatewayEnabled()) {
      await changePasscode({
        ttlockPwdId: current.ttlock_pwd_id,
        passcode: body.passcode ? nextPasscode : undefined,
        name: body.name,
        start,
        end,
      });
    } else if (current.ttlock_pwd_id && ttlockConfigured() && !ttlockGatewayEnabled() && body.passcode) {
      return jsonResponse({
        error: "Cloud passcodes cannot be rewritten without a gateway. Create a new offline code instead.",
      }, 400);
    } else if (current.ttlock_pwd_id && !ttlockConfigured() && !allowDevSkipTtlock()) {
      return jsonResponse({ error: "TTLock credentials are not configured" }, 500);
    }

    const { data: row, error } = await admin
      .from("lock_codes")
      .update({
        passcode: nextPasscode,
        name: body.name ?? current.name,
        valid_from: start?.toISOString() ?? current.valid_from,
        valid_to: end?.toISOString() ?? current.valid_to,
        is_today_code: body.setAsTodayCode ?? current.is_today_code,
      })
      .eq("id", current.id)
      .select("*")
      .single();
    if (error) throw error;

    if (row.is_today_code) {
      await admin.from("daily_codes").upsert(
        {
          service_date: vietnamDateString(),
          passcode: row.passcode,
          ttlock_pwd_id: row.ttlock_pwd_id,
          valid_from: row.valid_from,
          valid_to: row.valid_to,
          status: "active",
        },
        { onConflict: "service_date" },
      );
    }

    await admin.from("admin_audit").insert({
      actor_id: user.id,
      action: "UPDATE",
      target_table: "lock_codes",
      target_id: String(row.id),
      before: current,
      after: row,
    });

    return jsonResponse({ code: row });
  } catch (error) {
    return jsonResponse({ error: errorMessage(error) }, errorStatus(error));
  }
});
