import { addDays, vietnamDateString, vietnamDayBounds } from "./time.ts";
import { createAdminClient } from "./supabase.ts";

type AdminClient = ReturnType<typeof createAdminClient>;

export function parseVndAmount(raw: unknown) {
  const amount = Number(raw);
  return Number.isFinite(amount) ? Math.round(amount) : null;
}

async function openMembership(
  admin: AdminClient,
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

export async function fulfillPaidOrder(
  admin: AdminClient,
  invoiceNumber: string,
  amount: number,
  txnId: string,
  payload: Record<string, unknown>,
) {
  const { data: existing } = await admin
    .from("payments")
    .select("id")
    .eq("provider_txn_id", txnId)
    .maybeSingle();
  if (existing) return { ok: true, duplicate: true };

  const { data: order, error: orderError } = await admin
    .from("orders")
    .select("id, user_id, plan_id, amount_vnd, status, expires_at")
    .eq("transfer_code", invoiceNumber)
    .maybeSingle();
  if (orderError) throw orderError;
  if (!order) return { ok: false, status: 404, error: "Order not found" };
  if (order.status === "paid") return { ok: true, alreadyPaid: true };
  if (order.amount_vnd !== amount) {
    return { ok: false, status: 400, error: "Amount mismatch" };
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
  return { ok: true };
}
