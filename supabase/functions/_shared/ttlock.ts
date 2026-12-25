import { md5Hex } from "./md5.ts";

const TOKEN_URL = "https://euapi.ttlock.com/oauth2/token";
const API_BASE = "https://euapi.ttlock.com";

type TokenCache = { accessToken: string; expiresAt: number };
let tokenCache: TokenCache | null = null;

async function formPost(url: string, fields: Record<string, string>) {
  const body = new URLSearchParams(fields);
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const data = await response.json();
  if (!response.ok || (typeof data.errcode === "number" && data.errcode !== 0)) {
    throw new Error(data.errmsg || data.error_description || `TTLock request failed (${response.status})`);
  }
  return data;
}

export function ttlockConfigured() {
  return Boolean(
    Deno.env.get("TTLOCK_CLIENT_ID") &&
      Deno.env.get("TTLOCK_CLIENT_SECRET") &&
      Deno.env.get("TTLOCK_USERNAME") &&
      Deno.env.get("TTLOCK_PASSWORD") &&
      Deno.env.get("TTLOCK_LOCK_ID"),
  );
}

export function allowDevSkipTtlock() {
  return Deno.env.get("BAM_DEV_SKIP_TTLOCK") === "true";
}

export function ttlockGatewayEnabled() {
  return Deno.env.get("TTLOCK_USE_GATEWAY") === "true";
}

function hourTimestamp(date: Date) {
  return Math.floor(date.getTime() / 3_600_000) * 3_600_000;
}

async function getAccessToken() {
  if (tokenCache && tokenCache.expiresAt > Date.now() + 30_000) {
    return tokenCache.accessToken;
  }
  const password = md5Hex(Deno.env.get("TTLOCK_PASSWORD") ?? "");
  const data = await formPost(TOKEN_URL, {
    client_id: Deno.env.get("TTLOCK_CLIENT_ID") ?? "",
    client_secret: Deno.env.get("TTLOCK_CLIENT_SECRET") ?? "",
    username: Deno.env.get("TTLOCK_USERNAME") ?? "",
    password,
  });
  tokenCache = {
    accessToken: data.access_token,
    expiresAt: Date.now() + Number(data.expires_in ?? 3600) * 1000,
  };
  return tokenCache.accessToken;
}

async function lockRequest(path: string, fields: Record<string, string>) {
  const accessToken = await getAccessToken();
  return formPost(`${API_BASE}${path}`, {
    clientId: Deno.env.get("TTLOCK_CLIENT_ID") ?? "",
    accessToken,
    lockId: Deno.env.get("TTLOCK_LOCK_ID") ?? "",
    date: String(Date.now()),
    ...fields,
  });
}

export async function getPeriodPasscode(start: Date, end: Date, name: string) {
  const data = await lockRequest("/v3/keyboardPwd/get", {
    keyboardPwdType: "3",
    keyboardPwdName: name,
    startDate: String(hourTimestamp(start)),
    endDate: String(hourTimestamp(end)),
  });
  return {
    passcode: String(data.keyboardPwd),
    ttlockPwdId: Number(data.keyboardPwdId),
  };
}

export async function addCustomPasscode(input: {
  passcode: string;
  name?: string;
  start: Date;
  end: Date;
}) {
  const data = await lockRequest("/v3/keyboardPwd/add", {
    keyboardPwd: input.passcode,
    keyboardPwdName: input.name ?? "BAM Studio",
    keyboardPwdType: "3",
    startDate: String(input.start.getTime()),
    endDate: String(input.end.getTime()),
    addType: "2",
  });
  return { ttlockPwdId: Number(data.keyboardPwdId) };
}

export async function changePasscode(input: {
  ttlockPwdId: number;
  passcode?: string;
  name?: string;
  start?: Date;
  end?: Date;
}) {
  const fields: Record<string, string> = {
    keyboardPwdId: String(input.ttlockPwdId),
    changeType: "2",
  };
  if (input.passcode) fields.keyboardPwd = input.passcode;
  if (input.name) fields.keyboardPwdName = input.name;
  if (input.start) fields.startDate = String(input.start.getTime());
  if (input.end) fields.endDate = String(input.end.getTime());
  await lockRequest("/v3/keyboardPwd/change", fields);
}

export async function deletePasscode(ttlockPwdId: number) {
  await lockRequest("/v3/keyboardPwd/delete", {
    keyboardPwdId: String(ttlockPwdId),
    deleteType: "2",
  });
}
