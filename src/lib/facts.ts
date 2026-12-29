const COUNT = new Intl.NumberFormat("en-US");
const DAY = new Intl.DateTimeFormat("en-US", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });

export const formatCount = (n: number): string => COUNT.format(n);

export const formatTokens = (n: number): string => `${formatCount(n)} ${n === 1 ? "token" : "tokens"}`;

export function formatDay(iso: string): string {
  const t = Date.parse(iso);
  return Number.isNaN(t) ? "" : DAY.format(t);
}
