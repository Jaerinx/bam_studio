const TZ = "Asia/Ho_Chi_Minh";

export function vietnamDateString(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function vietnamDayBounds(dateString: string) {
  const start = new Date(`${dateString}T00:00:00+07:00`);
  const end = new Date(`${dateString}T23:59:59.999+07:00`);
  return { start, end };
}

export function vietnamTtlockDayBounds(dateString: string) {
  const start = new Date(`${dateString}T00:00:00+07:00`);
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
  return { start, end };
}

export function addDays(date: Date, days: number) {
  return new Date(date.getTime() + days * 24 * 60 * 60 * 1000);
}

export function randomDigits(length = 6) {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => String(b % 10)).join("");
}

export function randomTransferCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return `BAM${Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("")}`;
}
