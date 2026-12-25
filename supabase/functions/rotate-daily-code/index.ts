import { handleOptions, jsonResponse } from "../_shared/cors.ts";
import { createAdminClient, errorMessage, requireSuperAdmin } from "../_shared/supabase.ts";
import { randomDigits, vietnamDateString, vietnamTtlockDayBounds } from "../_shared/time.ts";
import { allowDevSkipTtlock, getPeriodPasscode, ttlockConfigured } from "../_shared/ttlock.ts";

async function authorize(req: Request) {
  const cronSecret = Deno.env.get("CRON_SECRET");
  const header = req.headers.get("x-cron-secret");
  if (cronSecret && header === cronSecret) return { actorId: null as string | null };
  const { user } = await requireSuperAdmin(req);
  return { actorId: user.id };
}

Deno.serve(async (req) => {
  const options = handleOptions(req);
  if (options) return options;

  try {
    const { actorId } = await authorize(req);
    const body = req.method === "POST" ? await req.json().catch(() => ({})) : {};
    const serviceDate = typeof body.serviceDate === "string" ? body.serviceDate : vietnamDateString();
    const { start, end } = vietnamTtlockDayBounds(serviceDate);
    const admin = createAdminClient();

    const { data: existing } = await admin
      .from("daily_codes")
      .select("id, status")
      .eq("service_date", serviceDate)
      .maybeSingle();
    if (existing?.status === "active" && !body.force) {
      return jsonResponse({ ok: true, alreadyExists: true, serviceDate });
    }

    let passcode: string;
    let ttlockPwdId: number | null = null;
    if (ttlockConfigured()) {
      const created = await getPeriodPasscode(start, end, `BAM ${serviceDate}`);
      passcode = created.passcode;
      ttlockPwdId = created.ttlockPwdId;
    } else if (allowDevSkipTtlock()) {
      passcode = randomDigits(6);
    } else {
      return jsonResponse({ error: "TTLock credentials are not configured" }, 500);
    }

    if (existing) {
      await admin.from("daily_codes").update({ status: "replaced" }).eq("id", existing.id);
    }

    const { data: row, error } = await admin
      .from("daily_codes")
      .upsert(
        {
          service_date: serviceDate,
          passcode,
          ttlock_pwd_id: ttlockPwdId,
          valid_from: start.toISOString(),
          valid_to: end.toISOString(),
          status: "active",
        },
        { onConflict: "service_date" },
      )
      .select("service_date, valid_from, valid_to, ttlock_pwd_id")
      .single();
    if (error) throw error;

    await admin.from("lock_codes").insert({
      ttlock_pwd_id: ttlockPwdId,
      passcode,
      name: `Daily ${serviceDate}`,
      kind: "daily",
      valid_from: start.toISOString(),
      valid_to: end.toISOString(),
      status: "active",
      is_today_code: serviceDate === vietnamDateString(),
      created_by: actorId,
    });

    await admin.from("admin_audit").insert({
      actor_id: actorId,
      action: "ROTATE",
      target_table: "daily_codes",
      target_id: serviceDate,
      after: row,
    });

    return jsonResponse({ ok: true, code: row });
  } catch (error) {
    const status = typeof error === "object" && error && "status" in error ? Number((error as { status: number }).status) : 400;
    return jsonResponse({ error: errorMessage(error) }, status);
  }
});
