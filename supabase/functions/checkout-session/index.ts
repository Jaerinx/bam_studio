import { handleOptions, jsonResponse } from "../_shared/cors.ts";
import { buildSepayCheckout, sepayCheckoutConfigured } from "../_shared/sepay.ts";
import { createAdminClient, errorMessage, errorStatus, requireUser } from "../_shared/supabase.ts";
import { buildVietQrPayload, vietQrImageUrl } from "../_shared/vietqr.ts";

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

    const bankCode = Deno.env.get("BANK_CODE") ?? "";
    const bankBin = Deno.env.get("BANK_BIN") ?? "";
    const accountNumber = Deno.env.get("BANK_ACCOUNT") ?? "";
    const accountName = Deno.env.get("ACCOUNT_NAME") ?? "";

    return jsonResponse({
      order,
      plan,
      payment: {
        provider: "vietqr",
        bankCode,
        accountNumber,
        accountName,
        amountVnd: order.amount_vnd,
        transferCode: order.transfer_code,
        qrPayload:
          bankBin && accountNumber
            ? buildVietQrPayload({
                bankBin,
                accountNumber,
                amountVnd: order.amount_vnd,
                transferCode: order.transfer_code,
              })
            : null,
        qrImageUrl:
          bankCode && accountNumber
            ? vietQrImageUrl({
                bankCode,
                accountNumber,
                accountName,
                amountVnd: order.amount_vnd,
                transferCode: order.transfer_code,
              })
            : null,
      },
    });
  } catch (error) {
    return jsonResponse({ error: errorMessage(error) }, errorStatus(error));
  }
});
