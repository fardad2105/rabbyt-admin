const LOCALE = "en-GB";

const integer = new Intl.NumberFormat(LOCALE);
export const formatNumber = (value: number) => integer.format(value);

export function formatMoney(value: number, currency: "MYR" | "IDR") {
  return new Intl.NumberFormat(LOCALE, {
    style: "currency",
    currency,
    maximumFractionDigits: currency === "IDR" ? 0 : 2,
  }).format(value);
}

/** "2026-11-22 14:05 UTC", the format the prototype uses for audit-style times. */
export function formatUtc(iso: string) {
  return `${new Date(iso).toISOString().replace("T", " ").slice(0, 16)} UTC`;
}

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join("");
}
