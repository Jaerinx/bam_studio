import { handleOptions, jsonResponse } from "../_shared/cors.ts";
import { buildSepayCheckout, sepayCheckoutConfigured } from "../_shared/sepay.ts";
import { createAdminClient, errorMessage, errorStatus, requireUser } from "../_shared/supabase.ts";
import { randomTransferCode } from "../_shared/time.ts";
import { buildVietQrPayment, vietQrConfigured } from "../_shared/vietqr.ts";

Deno.serve(async (req) => {
  const options = handleOptions(req);
  if (options) return options;

  try {
    const { user } = await requireUser(req);
    const { planId } = await req.json();
    if (!planId) return jsonResponse({ error: "planId is required" }, 400);

    const admin = createAdminClient();
    const { data: plan, error: planError } = await admin
      .from("plans")
      .select("id, name, price_vnd, duration_days, active, kind")
      .eq("id", planId)
      .maybeSingle();
    if (planError) throw planError;
    if (!plan?.active) return jsonResponse({ error: "That pass is not available" }, 400);
    if (!sepayCheckoutConfigured() && !vietQrConfigured()) {
      return jsonResponse({ error: "Payment is not configured" }, 503);
    }

    const transferCode = randomTransferCode();
    const { data: order, error: orderError } = await admin
      .from("orders")
      .insert({
        user_id: user.id,
        plan_id: plan.id,
        amount_vnd: plan.price_vnd,
        transfer_code: transferCode,
        status: "pending",
      })
      .select("id, amount_vnd, transfer_code, status, expires_at, plan_id")
      .single();
    if (orderError) throw orderError;

    if (sepayCheckoutConfigured()) {
      const checkout = await buildSepayCheckout({
        orderId: order.id,
        invoiceNumber: order.transfer_code,
        amountVnd: plan.price_vnd,
        description: `Thanh toan ${plan.name} ${order.transfer_code}`,
        customerId: user.id,
      });
      return jsonResponse({ order, plan, payment: checkout });
    }

    return jsonResponse({
      order,
      plan,
      payment: buildVietQrPayment({
        amountVnd: plan.price_vnd,
        transferCode,
      }),
    });
  } catch (error) {
    return jsonResponse({ error: errorMessage(error) }, errorStatus(error));
  }
});
