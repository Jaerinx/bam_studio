const SIGNED_FIELDS = [
  "order_amount",
  "merchant",
  "currency",
  "operation",
  "order_description",
  "order_invoice_number",
  "customer_id",
  "payment_method",
  "success_url",
  "error_url",
  "cancel_url",
] as const;

export const CHECKOUT_FORM_FIELDS = [
  "order_amount",
  "merchant",
  "currency",
  "operation",
  "order_description",
  "order_invoice_number",
  "customer_id",
  "payment_method",
  "success_url",
  "error_url",
  "cancel_url",
  "lang",
  "signature",
] as const;

export type SepayCheckoutFields = Record<string, string>;

export type SepayCheckout = {
  provider: "sepay_pg";
  checkoutUrl: string;
  checkoutFields: SepayCheckoutFields;
  formFields: readonly string[];
};

function sepayEnv() {
  return (Deno.env.get("SEPAY_ENV") ?? "sandbox").trim().toLowerCase();
}

export function sepayCheckoutConfigured() {
  return Boolean(Deno.env.get("SEPAY_MERCHANT_ID") && Deno.env.get("SEPAY_MERCHANT_SECRET"));
}

export function sepayCheckoutUrl() {
  return sepayEnv() === "production"
    ? "https://pay.sepay.vn/v1/checkout/init"
    : "https://pay-sandbox.sepay.vn/v1/checkout/init";
}

export function sepayApiBase() {
  return sepayEnv() === "production"
    ? "https://pgapi.sepay.vn"
    : "https://pgapi-sandbox.sepay.vn";
}

export async function fetchSepayOrder(invoiceNumber: string) {
  const merchantId = Deno.env.get("SEPAY_MERCHANT_ID");
  const merchantSecret = Deno.env.get("SEPAY_MERCHANT_SECRET");
  if (!merchantId || !merchantSecret) {
    throw new Error("SePay merchant credentials are not set");
  }

  const auth = btoa(`${merchantId}:${merchantSecret}`);
  const response = await fetch(
    `${sepayApiBase()}/v1/order/detail/${encodeURIComponent(invoiceNumber)}`,
    {
      headers: {
        Authorization: `Basic ${auth}`,
        Accept: "application/json",
      },
    },
  );
  if (response.status === 404) return null;
  if (!response.ok) {
    throw new Error(`SePay order lookup failed (${response.status})`);
  }
  const payload = await response.json() as { data?: Record<string, unknown> };
  return payload.data ?? null;
}

export function appPublicUrl() {
  return (Deno.env.get("APP_PUBLIC_URL") ?? "https://jaerinx.github.io/bam_studio").replace(/\/$/, "");
}

export function checkoutReturnUrl(orderId: string, payment: "success" | "error" | "cancel") {
  return `${appPublicUrl()}/#/checkout/${orderId}?payment=${payment}`;
}

function isUnsignedValue(value: string | undefined) {
  return value == null || value === "" || value === "0";
}

async function hmacSha256Base64(message: string, secret: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  const bytes = new Uint8Array(signature);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

export async function signCheckoutFields(fields: Record<string, string>, secret: string) {
  const signed = SIGNED_FIELDS
    .filter((field) => !isUnsignedValue(fields[field]))
    .map((field) => `${field}=${fields[field]}`);
  return hmacSha256Base64(signed.join(","), secret);
}

export async function buildSepayCheckout(input: {
  orderId: string;
  invoiceNumber: string;
  amountVnd: number;
  description: string;
  customerId: string;
}): Promise<SepayCheckout> {
  const merchantId = Deno.env.get("SEPAY_MERCHANT_ID");
  const merchantSecret = Deno.env.get("SEPAY_MERCHANT_SECRET");
  if (!merchantId || !merchantSecret) {
    throw new Error("SePay merchant credentials are not set");
  }

  const fields: Record<string, string> = {
    order_amount: String(input.amountVnd),
    merchant: merchantId,
    currency: "VND",
    operation: "PURCHASE",
    order_description: input.description,
    order_invoice_number: input.invoiceNumber,
    customer_id: input.customerId,
    payment_method: "BANK_TRANSFER",
    success_url: checkoutReturnUrl(input.orderId, "success"),
    error_url: checkoutReturnUrl(input.orderId, "error"),
    cancel_url: checkoutReturnUrl(input.orderId, "cancel"),
    lang: "vi",
  };
  fields.signature = await signCheckoutFields(fields, merchantSecret);

  return {
    provider: "sepay_pg",
    checkoutUrl: sepayCheckoutUrl(),
    checkoutFields: fields,
    formFields: CHECKOUT_FORM_FIELDS,
  };
}

export function timingSafeEqual(left: string, right: string) {
  const encoder = new TextEncoder();
  const a = encoder.encode(left);
  const b = encoder.encode(right);
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}
