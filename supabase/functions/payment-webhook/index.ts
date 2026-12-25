import { handleOptions, jsonResponse } from "../_shared/cors.ts";
import { createAdminClient, errorMessage } from "../_shared/supabase.ts";
import { addDays, vietnamDateString, vietnamDayBounds } from "../_shared/time.ts";

function extractTransferCode(payload: Record<string, unknown>) {
  const candidates = [payload.code, payload.content, payload.description, payload.transferContent]
    .filter((value) => typeof value === "string")
    .join(" ");
  const match = candidates.toUpperCase().match(/BAM[A-Z0-9]{8}/);
  return match?.[0] ?? null;
}

function extractAmount(payload: Record<string, unknown>) {
  const raw = payload.transferAmount ?? payload.amount ?? payload.transfer_amount;
  const amount = Number(raw);
  return Number.isFinite(amount) ? amount : null;
}

function extractTxnId(payload: Record<string, unknown>) {
  const raw = payload.id ?? payload.referenceCode ?? payload.transactionId ?? payload.orderCode;
  return raw == null ? null : String(raw);
}

function verifyWebhook(req: Request) {
  const secret = Deno.env.get("PAYMENT_WEBHOOK_SECRET");
  if (!secret) throw new Error("PAYMENT_WEBHOOK_SECRET is not set");
  const headerSecret =
    req.headers.get("x-webhook-secret") ??
    req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ??
    req.headers.get("secure-token");
  if (headerSecret !== secret) {
    throw Object.assign(new Error("Invalid webhook secret"), { status: 401 });
  }
}

async function openMembership(
  admin: ReturnType<typeof createAdminClient>,
  userId: string,
  plan: { id: number; kind: string; duration_days: number },
) {
  const now = new Date();
  const { data: current } = await admin
    .from("memberships")
    .select("id, ends_at, status")
    .eq("user_id", userId)
    .eq("status", "active")
    .gt("ends_at", now.toISOString())
    .order("ends_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  let startsAt = now;
  let endsAt: Date;
  if (plan.kind === "day") {
    const bounds = vietnamDayBounds(vietnamDateString(now));
    startsAt = bounds.start;
    endsAt = bounds.end;
  } else {
    const base = current?.ends_at ? new Date(current.ends_at) : now;
    startsAt = current ? new Date(current.ends_at) : now;
    endsAt = addDays(base > now ? base : now, plan.duration_days);
  }

  const { error } = await admin.from("memberships").insert({
    user_id: userId,
    plan_id: plan.id,
    starts_at: startsAt.toISOString(),
    ends_at: endsAt.toISOString(),
    status: "active",
    source: "payment",
  });
  if (error) throw error;
}

Deno.serve(async (req) => {
  const options = handleOptions(req);
  if (options) return options;

  try {
    verifyWebhook(req);
    const payload = (await req.json()) as Record<string, unknown>;
    if (payload.transferType && payload.transferType !== "in") {
      return jsonResponse({ success: true, ignored: true });
    }

    const transferCode = extractTransferCode(payload);
    const amount = extractAmount(payload);
    const txnId = extractTxnId(payload);
    if (!transferCode || !amount || !txnId) {
      return jsonResponse({ success: false, error: "Unrecognized payment payload" }, 400);
    }

    const admin = createAdminClient();
    const { data: existing } = await admin
      .from("payments")
      .select("id")
      .eq("provider_txn_id", txnId)
      .maybeSingle();
    if (existing) return jsonResponse({ success: true, duplicate: true });

    const { data: order, error: orderError } = await admin
      .from("orders")
      .select("id, user_id, plan_id, amount_vnd, status, expires_at")
      .eq("transfer_code", transferCode)
      .maybeSingle();
    if (orderError) throw orderError;
    if (!order) return jsonResponse({ success: false, error: "Order not found" }, 404);
    if (order.status === "paid") return jsonResponse({ success: true, alreadyPaid: true });
    if (order.amount_vnd !== amount) {
      return jsonResponse({ success: false, error: "Amount mismatch" }, 400);
    }

    const { data: plan, error: planError } = await admin
      .from("plans")
      .select("id, kind, duration_days")
      .eq("id", order.plan_id)
      .single();
    if (planError) throw planError;

    const { error: payError } = await admin.from("payments").insert({
      order_id: order.id,
      provider_txn_id: txnId,
      amount_vnd: amount,
      raw_payload: payload,
    });
    if (payError) throw payError;

    const { error: updateError } = await admin
      .from("orders")
      .update({ status: "paid", paid_at: new Date().toISOString() })
      .eq("id", order.id);
    if (updateError) throw updateError;

    await openMembership(admin, order.user_id, plan);
    return jsonResponse({ success: true });
  } catch (error) {
    const status = typeof error === "object" && error && "status" in error ? Number((error as { status: number }).status) : 400;
    return jsonResponse({ success: false, error: errorMessage(error) }, status);
  }
});
