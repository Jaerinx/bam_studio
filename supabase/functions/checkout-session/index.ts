import { handleOptions, jsonResponse } from "../_shared/cors.ts";
import { fulfillPaidOrder, parseVndAmount } from "../_shared/fulfill.ts";
import { buildSepayCheckout, fetchSepayOrder, sepayCheckoutConfigured } from "../_shared/sepay.ts";
import { createAdminClient, errorMessage, errorStatus, requireUser } from "../_shared/supabase.ts";
import { buildVietQrPayment } from "../_shared/vietqr.ts";

function asRecord(value: unknown) {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

async function reconcileSepayOrder(
  admin: ReturnType<typeof createAdminClient>,
  invoiceNumber: string,
) {
  const remote = await fetchSepayOrder(invoiceNumber);
  if (!remote || remote.order_status !== "CAPTURED") return false;

  const transactions = Array.isArray(remote.transactions) ? remote.transactions : [];
  const approved = transactions
    .map((item) => asRecord(item))
    .find((item) => item?.transaction_status === "APPROVED") ?? asRecord(transactions[0]);
  const amount = parseVndAmount(remote.order_amount ?? approved?.transaction_amount);
  const txnId = approved?.transaction_id ?? approved?.id ?? remote.id ?? invoiceNumber;
  if (!amount || txnId == null) return false;

  const result = await fulfillPaidOrder(
    admin,
    invoiceNumber,
    amount,
    String(txnId),
    { source: "sepay_reconcile", order: remote },
  );
  return result.ok;
}

Deno.serve(async (req) => {
  const options = handleOptions(req);
  if (options) return options;

  try {
    const { user } = await requireUser(req);
    const { orderId } = await req.json();
    if (!orderId) return jsonResponse({ error: "orderId is required" }, 400);

    const admin = createAdminClient();
    const { data: order, error: orderError } = await admin
      .from("orders")
      .select("id, user_id, plan_id, amount_vnd, transfer_code, status, expires_at")
      .eq("id", orderId)
      .maybeSingle();
    if (orderError) throw orderError;
    if (!order || order.user_id !== user.id) {
      return jsonResponse({ error: "Order not found" }, 404);
    }

    const { data: plan, error: planError } = await admin
      .from("plans")
      .select("id, name, price_vnd, duration_days, active, kind")
      .eq("id", order.plan_id)
      .maybeSingle();
    if (planError) throw planError;

    if (order.status === "pending" && sepayCheckoutConfigured()) {
      await reconcileSepayOrder(admin, order.transfer_code);
      const { data: refreshed } = await admin
        .from("orders")
        .select("id, user_id, plan_id, amount_vnd, transfer_code, status, expires_at")
        .eq("id", orderId)
        .maybeSingle();
      if (refreshed) Object.assign(order, refreshed);
    }

    if (order.status === "paid") {
      return jsonResponse({ order, plan, payment: { provider: "paid" } });
    }
    if (order.status !== "pending") {
      return jsonResponse({ error: "That order can no longer be paid" }, 400);
    }

    if (sepayCheckoutConfigured()) {
      const checkout = await buildSepayCheckout({
        orderId: order.id,
        invoiceNumber: order.transfer_code,
        amountVnd: order.amount_vnd,
        description: `Thanh toan ${plan?.name ?? "pass"} ${order.transfer_code}`,
        customerId: user.id,
      });
      return jsonResponse({ order, plan, payment: checkout });
    }

    return jsonResponse({
      order,
      plan,
      payment: buildVietQrPayment({
        amountVnd: order.amount_vnd,
        transferCode: order.transfer_code,
      }),
    });
  } catch (error) {
    return jsonResponse({ error: errorMessage(error) }, errorStatus(error));
  }
});
