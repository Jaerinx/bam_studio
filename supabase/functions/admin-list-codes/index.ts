import { handleOptions, jsonResponse } from "../_shared/cors.ts";
import { errorMessage, errorStatus, requireSuperAdmin } from "../_shared/supabase.ts";

Deno.serve(async (req) => {
  const options = handleOptions(req);
  if (options) return options;

  try {
    const { admin } = await requireSuperAdmin(req);
    const [{ data: daily, error: dailyError }, { data: codes, error: codesError }] = await Promise.all([
      admin.from("daily_codes").select("*").order("service_date", { ascending: false }).limit(30),
      admin.from("lock_codes").select("*").order("created_at", { ascending: false }).limit(100),
    ]);
    if (dailyError) throw dailyError;
    if (codesError) throw codesError;
    return jsonResponse({ daily, codes });
  } catch (error) {
    return jsonResponse({ error: errorMessage(error) }, errorStatus(error));
  }
});
