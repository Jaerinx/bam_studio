function tlv(id: string, value: string) {
  return `${id}${String(value.length).padStart(2, "0")}${value}`;
}

function crc16(payload: string) {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i += 1) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1;
      crc &= 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

export function buildVietQrPayload(input: {
  bankBin: string;
  accountNumber: string;
  amountVnd: number;
  transferCode: string;
}) {
  const merchant =
    tlv("00", "A000000727") +
    tlv(
      "01",
      tlv("00", input.bankBin) + tlv("01", input.accountNumber),
    ) +
    tlv("02", "QRIBFTTA");

  const additional = tlv("08", input.transferCode);
  const body =
    tlv("00", "01") +
    tlv("01", "12") +
    tlv("38", merchant) +
    tlv("53", "704") +
    tlv("54", String(input.amountVnd)) +
    tlv("58", "VN") +
    tlv("62", additional) +
    "6304";

  return body + crc16(body);
}

export function vietQrImageUrl(input: {
  bankCode: string;
  accountNumber: string;
  accountName: string;
  amountVnd: number;
  transferCode: string;
}) {
  const params = new URLSearchParams({
    amount: String(input.amountVnd),
    addInfo: input.transferCode,
    accountName: input.accountName,
  });
  return `https://img.vietqr.io/image/${input.bankCode}-${input.accountNumber}-compact2.png?${params}`;
}

export function vietQrConfigured() {
  const bankBin = Deno.env.get("BANK_BIN") ?? "";
  const bankCode = Deno.env.get("BANK_CODE") ?? "";
  const accountNumber = Deno.env.get("BANK_ACCOUNT") ?? "";
  return Boolean(accountNumber && (bankBin || bankCode));
}

export function buildVietQrPayment(input: {
  amountVnd: number;
  transferCode: string;
}) {
  const bankCode = Deno.env.get("BANK_CODE") ?? "";
  const bankBin = Deno.env.get("BANK_BIN") ?? "";
  const accountNumber = Deno.env.get("BANK_ACCOUNT") ?? "";
  const accountName = Deno.env.get("ACCOUNT_NAME") ?? "";
  if (!vietQrConfigured()) {
    throw Object.assign(new Error("Payment is not configured"), { status: 503 });
  }

  return {
    provider: "vietqr" as const,
    bankCode,
    accountNumber,
    accountName,
    amountVnd: input.amountVnd,
    transferCode: input.transferCode,
    qrPayload: bankBin
      ? buildVietQrPayload({
          bankBin,
          accountNumber,
          amountVnd: input.amountVnd,
          transferCode: input.transferCode,
        })
      : null,
    qrImageUrl: bankCode
      ? vietQrImageUrl({
          bankCode,
          accountNumber,
          accountName,
          amountVnd: input.amountVnd,
          transferCode: input.transferCode,
        })
      : null,
  };
}
