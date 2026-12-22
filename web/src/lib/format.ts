export const fmtNum = (n: number) => new Intl.NumberFormat("en-US").format(Math.round(n));
export const fmtHours = (h: number) => `${fmtNum(h)}h`;
export function fmtTokens(n: number) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k`;
  return String(n);
}
export function fmtDuration(ms: number) {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${String(s % 60).padStart(2, "0")}s`;
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`;
}
export function fmtAgo(ts: number) {
  const d = Date.now() - ts;
  if (d < 60_000) return "just now";
  if (d < 3_600_000) return `${Math.floor(d / 60_000)}m ago`;
  if (d < 86_400_000) return `${Math.floor(d / 3_600_000)}h ago`;
  return new Date(ts).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}
export function fmtMoney(n: number | null | undefined, currency = "USD") {
  if (n == null) return "—";
  return new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 0 }).format(n);
}
export const totalTokens = (u: { input: number; output: number; cacheRead: number; cacheWrite: number }) =>
  u.input + u.output + u.cacheRead + u.cacheWrite;
export const planLabel = (tier?: string, sub?: string) => {
  if (tier === "max_20x") return "Max 20×";
  if (tier === "max_5x") return "Max 5×";
  if (sub) return sub[0].toUpperCase() + sub.slice(1);
  return "Subscription";
};
export const modelLabel = (m: string) => {
  const s = m.replace(/^claude-/, "");
  if (/^fable/.test(s)) return "Fable" + (s.match(/[\d-]+$/)?.[0] ? " " + s.match(/[\d-]+$/)![0].replace(/^-/, "").replace(/-/g, ".") : "");
  if (/^opus/.test(s)) return "Opus" + (s.match(/[\d-]+$/)?.[0] ? " " + s.match(/[\d-]+$/)![0].replace(/^-/, "").replace(/-/g, ".") : "");
  if (/^sonnet/.test(s)) return "Sonnet" + (s.match(/[\d-]+$/)?.[0] ? " " + s.match(/[\d-]+$/)![0].replace(/^-/, "").replace(/-/g, ".") : "");
  if (/^haiku/.test(s)) return "Haiku" + (s.match(/[\d-]+$/)?.[0] ? " " + s.match(/[\d-]+$/)![0].replace(/^-/, "").replace(/-/g, ".") : "");
  return s;
};
