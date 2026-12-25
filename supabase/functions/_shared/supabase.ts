import { createClient, type SupabaseClient, type User } from "npm:@supabase/supabase-js@2.112.3";

function requiredEnv(name: string) {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
}

function firstNamedKey(raw: string | undefined) {
  if (!raw) return undefined;
  try {
    const parsed = JSON.parse(raw) as Record<string, string>;
    return parsed.default ?? Object.values(parsed)[0];
  } catch {
    return raw;
  }
}

export function getSupabaseUrl() {
  return requiredEnv("SUPABASE_URL");
}

export function getPublishableKey() {
  return (
    Deno.env.get("SUPABASE_ANON_KEY") ??
    Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ??
    firstNamedKey(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS")) ??
    requiredEnv("SUPABASE_ANON_KEY")
  );
}

export function getServiceRoleKey() {
  return (
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ??
    Deno.env.get("SUPABASE_SECRET_KEY") ??
    firstNamedKey(Deno.env.get("SUPABASE_SECRET_KEYS")) ??
    requiredEnv("SUPABASE_SERVICE_ROLE_KEY")
  );
}

export function createAdminClient() {
  return createClient(getSupabaseUrl(), getServiceRoleKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function createUserClient(req: Request) {
  const authHeader = req.headers.get("Authorization") ?? "";
  return createClient(getSupabaseUrl(), getPublishableKey(), {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function requireUser(req: Request): Promise<{ user: User; userClient: SupabaseClient }> {
  const userClient = createUserClient(req);
  const { data, error } = await userClient.auth.getUser();
  if (error || !data.user) {
    throw Object.assign(new Error("Sign in required"), { status: 401 });
  }
  return { user: data.user, userClient };
}

export async function requireSuperAdmin(req: Request) {
  const { user, userClient } = await requireUser(req);
  const admin = createAdminClient();
  const { data: profile, error } = await admin
    .from("profiles")
    .select("id, role, email")
    .eq("id", user.id)
    .maybeSingle();
  if (error) throw error;
  if (profile?.role !== "super_admin") {
    throw Object.assign(new Error("Super admin access required"), { status: 403 });
  }
  return { user, userClient, admin, profile };
}

export function errorStatus(error: unknown) {
  if (typeof error === "object" && error && "status" in error) {
    const status = Number((error as { status: number }).status);
    if (status >= 400 && status < 600) return status;
  }
  return 400;
}

export function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}
