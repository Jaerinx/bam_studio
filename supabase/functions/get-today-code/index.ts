import { handleOptions, jsonResponse } from "../_shared/cors.ts";
import { createAdminClient, errorMessage, errorStatus, requireUser } from "../_shared/supabase.ts";
import { vietnamDateString } from "../_shared/time.ts";

Deno.serve(async (req) => {
  const options = handleOptions(req);
  if (options) return options;

  try {
    const { user } = await requireUser(req);
    const admin = createAdminClient();
    const { data: profile } = await admin
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();

    const now = new Date().toISOString();
    const { data: membership } = await admin
      .from("memberships")
      .select("id, starts_at, ends_at, status")
      .eq("user_id", user.id)
      .eq("status", "active")
      .lte("starts_at", now)
      .gte("ends_at", now)
      .limit(1)
      .maybeSingle();

    const isAdmin = profile?.role === "super_admin";
    if (!isAdmin && !membership) {
      return jsonResponse({ error: "An active pass is required to view today's code" }, 403);
    }

    const serviceDate = vietnamDateString();
    const { data: code, error } = await admin
      .from("daily_codes")
      .select("service_date, passcode, valid_from, valid_to, status")
      .eq("service_date", serviceDate)
      .eq("status", "active")
      .maybeSingle();
    if (error) throw error;
    if (!code) return jsonResponse({ error: "Today's code is not ready yet" }, 404);

    await admin.from("code_views").insert({
      user_id: user.id,
      service_date: serviceDate,
    });

    return jsonResponse({
      serviceDate: code.service_date,
      passcode: code.passcode,
      validFrom: code.valid_from,
      validTo: code.valid_to,
      membershipEndsAt: membership?.ends_at ?? null,
    });
  } catch (error) {
    return jsonResponse({ error: errorMessage(error) }, errorStatus(error));
  }
});
