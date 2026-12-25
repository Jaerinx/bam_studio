import { handleOptions, jsonResponse } from "../_shared/cors.ts";
import { errorMessage, errorStatus, requireSuperAdmin } from "../_shared/supabase.ts";
import { randomDigits, vietnamDateString, vietnamTtlockDayBounds } from "../_shared/time.ts";
import {
  addCustomPasscode,
  allowDevSkipTtlock,
  getPeriodPasscode,
  ttlockConfigured,
  ttlockGatewayEnabled,
} from "../_shared/ttlock.ts";

Deno.serve(async (req) => {
  const options = handleOptions(req);
  if (options) return options;

  try {
    const { user, admin } = await requireSuperAdmin(req);
    const body = await req.json();
    const day = vietnamTtlockDayBounds(vietnamDateString());
    const start = body.validFrom ? new Date(body.validFrom) : day.start;
    const end = body.validTo ? new Date(body.validTo) : day.end;
    const custom = typeof body.passcode === "string" && body.passcode.trim().length > 0;
    const passcode = custom ? String(body.passcode).trim() : randomDigits(6);
    if (custom && !/^\d{4,9}$/.test(passcode)) {
      return jsonResponse({ error: "Passcode must be 4 to 9 digits" }, 400);
    }
    if (custom && ttlockConfigured() && !ttlockGatewayEnabled()) {
      return jsonResponse({
        error: "Custom passcodes need a TTLock gateway. Leave digits blank to generate an offline cloud code.",
      }, 400);
    }

    let ttlockPwdId: number | null = null;
    let storedPasscode = passcode;
    if (ttlockConfigured()) {
      if (custom && ttlockGatewayEnabled()) {
        const created = await addCustomPasscode({
          passcode,
          name: body.name,
          start,
          end,
        });
        ttlockPwdId = created.ttlockPwdId;
      } else {
        const created = await getPeriodPasscode(start, end, body.name ?? "BAM Studio");
        storedPasscode = created.passcode;
        ttlockPwdId = created.ttlockPwdId;
      }
    } else if (!allowDevSkipTtlock()) {
      return jsonResponse({ error: "TTLock credentials are not configured" }, 500);
    }

    const { data: row, error } = await admin
      .from("lock_codes")
      .insert({
        ttlock_pwd_id: ttlockPwdId,
        passcode: storedPasscode,
        name: body.name ?? null,
        kind: custom ? "custom" : "random",
        valid_from: start.toISOString(),
        valid_to: end.toISOString(),
        status: "active",
        is_today_code: Boolean(body.setAsTodayCode),
        created_by: user.id,
      })
      .select("*")
      .single();
    if (error) throw error;

    if (body.setAsTodayCode) {
      const serviceDate = vietnamDateString();
      await admin.from("daily_codes").upsert(
        {
          service_date: serviceDate,
          passcode: storedPasscode,
          ttlock_pwd_id: ttlockPwdId,
          valid_from: start.toISOString(),
          valid_to: end.toISOString(),
          status: "active",
        },
        { onConflict: "service_date" },
      );
    }

    await admin.from("admin_audit").insert({
      actor_id: user.id,
      action: "CREATE",
      target_table: "lock_codes",
      target_id: String(row.id),
      after: row,
    });

    return jsonResponse({ code: row });
  } catch (error) {
    return jsonResponse({ error: errorMessage(error) }, errorStatus(error));
  }
});
