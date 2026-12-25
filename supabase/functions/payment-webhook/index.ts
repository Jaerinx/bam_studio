import { handleOptions, jsonResponse } from "../_shared/cors.ts";
import { fulfillPaidOrder, parseVndAmount } from "../_shared/fulfill.ts";
import { timingSafeEqual } from "../_shared/sepay.ts";
import { createAdminClient, errorMessage } from "../_shared/supabase.ts";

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
  return Number.isFinite(amount) ? Math.round(amount) : null;
}

function extractTxnId(payload: Record<string, unknown>) {
  const raw = payload.id ?? payload.referenceCode ?? payload.transactionId ?? payload.orderCode;
  return raw == null ? null : String(raw);
}

function readWebhookSecret(req: Request) {
  const authorization = req.headers.get("authorization") ?? "";
  const sepayApiKey = authorization.match(/^Apikey\s+(.+)$/i)?.[1]?.trim();
  if (sepayApiKey) return sepayApiKey;

  const secretHeader = authorization.match(/^(?:Secret|Bearer)\s+(.+)$/i)?.[1]?.trim();
  return (
    req.headers.get("x-secret-key") ??
    req.headers.get("x-webhook-secret") ??
    secretHeader ??
    req.headers.get("secure-token")
  );
}

function configuredSecret(...names: string[]) {
  for (const name of names) {
    const value = Deno.env.get(name)?.trim();
    if (value) return value;
  }
  return null;
}

function verifySecret(provided: string | null, expected: string | null, missingMessage: string) {
  if (!expected) throw new Error(missingMessage);
  if (!provided || !timingSafeEqual(provided, expected)) {
    throw Object.assign(new Error("Invalid webhook secret"), { status: 401 });
  }
}

function asRecord(value: unknown) {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

async function fulfillOrRespond(
  invoiceNumber: string,
  amount: number,
  txnId: string,
  payload: Record<string, unknown>,
) {
  const result = await fulfillPaidOrder(createAdminClient(), invoiceNumber, amount, txnId, payload);
  if (!result.ok) {
    return jsonResponse({ success: false, error: result.error }, result.status ?? 400);
  }
  return jsonResponse({ success: true, ...result });
}

async function handleSepayIpn(req: Request, payload: Record<string, unknown>) {
  verifySecret(
    readWebhookSecret(req),
    configuredSecret("SEPAY_IPN_SECRET", "PAYMENT_WEBHOOK_SECRET"),
    "SEPAY_IPN_SECRET is not set",
  );

  const notificationType = String(payload.notification_type ?? "");
  if (notificationType === "TRANSACTION_VOID") {
    return jsonResponse({ success: true, ignored: true });
  }
  if (notificationType !== "ORDER_PAID") {
    return jsonResponse({ success: true, ignored: true });
  }

  const order = asRecord(payload.order);
  const transaction = asRecord(payload.transaction);
  const invoiceNumber = typeof order?.order_invoice_number === "string"
    ? order.order_invoice_number
    : null;
  const amount = parseVndAmount(order?.order_amount ?? transaction?.transaction_amount);
  const txnId = transaction?.transaction_id ?? transaction?.id ?? order?.id;
  if (!invoiceNumber || !amount || txnId == null) {
    return jsonResponse({ success: false, error: "Unrecognized payment payload" }, 400);
  }

  return fulfillOrRespond(invoiceNumber, amount, String(txnId), payload);
}

async function handleBankWebhook(req: Request, payload: Record<string, unknown>) {
  verifySecret(
    readWebhookSecret(req),
    configuredSecret("PAYMENT_WEBHOOK_SECRET"),
    "PAYMENT_WEBHOOK_SECRET is not set",
  );

  if (payload.transferType && payload.transferType !== "in") {
    return jsonResponse({ success: true, ignored: true });
  }

  const transferCode = extractTransferCode(payload);
  const amount = extractAmount(payload);
  const txnId = extractTxnId(payload);
  if (!transferCode || !amount || !txnId) {
    return jsonResponse({ success: false, error: "Unrecognized payment payload" }, 400);
  }

  return fulfillOrRespond(transferCode, amount, txnId, payload);
}

Deno.serve(async (req) => {
  const options = handleOptions(req);
  if (options) return options;

  try {
    const payload = (await req.json()) as Record<string, unknown>;
    if (payload.notification_type || req.headers.get("x-secret-key")) {
      return await handleSepayIpn(req, payload);
    }
    return await handleBankWebhook(req, payload);
  } catch (error) {
    const status = typeof error === "object" && error && "status" in error ? Number((error as { status: number }).status) : 400;
    return jsonResponse({ success: false, error: errorMessage(error) }, status);
  }
});
