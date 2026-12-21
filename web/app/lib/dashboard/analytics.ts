/*
 * Pure helpers for /dashboard/analytics: reading the period from the URL,
 * the query sent to the backend, and the words and numbers on screen.
 * No server imports, so the page and the unit tests can both use them.
 */

export const PRESETS = [7, 30, 90] as const;
export type Preset = (typeof PRESETS)[number];

export type Period = {
  /** 7, 30 or 90, or null for a custom range. */
  days: Preset | null;
  from: string;
  to: string;
  compare: boolean;
  channel: string;
  device: string;
};

const DAY = 86_400_000;
const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** "2026-12-21" for a Date, in UTC (Ghana keeps UTC all year). */
export function isoDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function validDay(value: string | null): string | null {
  if (!value || !ISO.test(value)) return null;
  const t = Date.parse(`${value}T00:00:00Z`);
  return Number.isNaN(t) || isoDay(new Date(t)) !== value ? null : value;
}

export const CHANNELS = ["direct", "search", "social", "email", "paid", "referral"] as const;
export const DEVICES = ["mobile", "tablet", "desktop"] as const;

/**
 * The period on the page, from ?days=7|30|90 or ?from=&to= (a custom range,
 * at most a year, never past today). compare=off turns the comparison off.
 * Anything unreadable falls back to the last 30 days.
 */
export function readPeriod(params: URLSearchParams, today: Date = new Date()): Period {
  const end = isoDay(today);
  const compare = params.get("compare") !== "off";
  const channel = (CHANNELS as readonly string[]).includes(params.get("channel") ?? "") ? params.get("channel")! : "";
  const device = (DEVICES as readonly string[]).includes(params.get("device") ?? "") ? params.get("device")! : "";
  const base = { compare, channel, device };

  let from = validDay(params.get("from"));
  let to = validDay(params.get("to"));
  if (from || to) {
    to = to && to < end ? to : end;
    from = from ?? isoDay(new Date(Date.parse(`${to}T00:00:00Z`) - 29 * DAY));
    if (from > to) [from, to] = [to, from];
    const span = (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY;
    if (span > 365) from = isoDay(new Date(Date.parse(`${to}T00:00:00Z`) - 365 * DAY));
    return { days: null, from, to, ...base };
  }

  const asked = Number(params.get("days"));
  const days: Preset = (PRESETS as readonly number[]).includes(asked) ? (asked as Preset) : 30;
  return { days, from: isoDay(new Date(today.getTime() - (days - 1) * DAY)), to: end, ...base };
}

/** The query the backend's analytics views take. */
export function apiQuery(period: Period, extra: Record<string, string> = {}): string {
  const q = new URLSearchParams({ from: period.from, to: period.to, compare: period.compare ? "true" : "false" });
  if (period.channel) q.set("channel", period.channel);
  if (period.device) q.set("device", period.device);
  for (const [k, v] of Object.entries(extra)) q.set(k, v);
  return q.toString();
}

/** The page's own address for a period, keeping the other choices. */
export function periodHref(period: Period, change: Partial<Period>): string {
  const next = { ...period, ...change };
  const q = new URLSearchParams();
  if (next.days) {
    if (next.days !== 30) q.set("days", String(next.days));
  } else {
    q.set("from", next.from);
    q.set("to", next.to);
  }
  if (!next.compare) q.set("compare", "off");
  if (next.channel) q.set("channel", next.channel);
  if (next.device) q.set("device", next.device);
  const s = q.toString();
  return `/dashboard/analytics${s ? `?${s}` : ""}`;
}

const NUMBER = new Intl.NumberFormat("en-GB");
const SHORT_DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const LONG_DAY = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const FULL_DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export const count = (n: number) => NUMBER.format(Math.round(n));
export const percent = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(1)}%`;
export const shortDay = (iso: string) => SHORT_DAY.format(new Date(`${iso}T00:00:00Z`));
export const longDay = (iso: string) => LONG_DAY.format(new Date(`${iso}T00:00:00Z`));
export const fullDay = (iso: string) => FULL_DAY.format(new Date(`${iso}T00:00:00Z`));

/** "1 Dec to 21 Dec 2026", or "Last 30 days" for a preset. */
export function periodLabel(period: Period): string {
  if (period.days) return `Last ${period.days} days`;
  return `${shortDay(period.from)} to ${fullDay(period.to)}`;
}

/** 95 -> "1m 35s", 40 -> "40s". */
export function duration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  return s % 60 ? `${m}m ${s % 60}s` : `${m}m`;
}

/** 3.5 hours -> "3.5 hours", 0.4 -> "24 minutes", 50 -> "2.1 days". */
export function hours(h: number): string {
  if (h < 1) return `${Math.max(1, Math.round(h * 60))} minutes`;
  if (h < 48) return `${Number.isInteger(h) ? h : h.toFixed(1)} ${h === 1 ? "hour" : "hours"}`;
  return `${(h / 24).toFixed(1)} days`;
}

export type MetricKey =
  | "visitors"
  | "sessions"
  | "page_views"
  | "avg_engaged_seconds"
  | "bounce_rate"
  | "enquiries"
  | "conversion_rate";

export const METRIC_LABEL: Record<MetricKey, string> = {
  visitors: "Visitors",
  sessions: "Visits",
  page_views: "Page views",
  avg_engaged_seconds: "Time engaged per visit",
  bounce_rate: "Visits that left at once",
  enquiries: "Enquiries",
  conversion_rate: "Visits that enquired",
};

/** For bounce rate, fewer is better; for the rest, more is. */
const LOWER_IS_BETTER = new Set<string>(["bounce_rate"]);

export function metricValue(key: string, value: number): string {
  if (key === "avg_engaged_seconds") return duration(value);
  if (key === "bounce_rate" || key === "conversion_rate") return percent(value);
  return count(value);
}

export type Trend = { text: string; tone: "good" | "bad" | "flat"; arrow: "up" | "down" | "none" };

/** "+12% on the previous 30 days", coloured by whether that is good news. */
export function trend(key: string, change: number | null | undefined, previous: number | null | undefined): Trend | null {
  if (change === null || change === undefined) {
    if (previous === 0) return { text: "None in the previous period", tone: "flat", arrow: "none" };
    return null;
  }
  if (change === 0) return { text: "No change on the previous period", tone: "flat", arrow: "none" };
  const up = change > 0;
  const good = LOWER_IS_BETTER.has(key) ? !up : up;
  const size = Math.abs(change);
  return {
    text: `${up ? "Up" : "Down"} ${Number.isInteger(size) ? size : size.toFixed(1)}% on the previous period`,
    tone: good ? "good" : "bad",
    arrow: up ? "up" : "down",
  };
}

/** Round numbers for a chart's value axis: 0 and up to four steps at or above the top. */
export function niceTicks(max: number, steps = 4): number[] {
  if (!(max > 0)) return [0, 1];
  const raw = max / steps;
  const power = 10 ** Math.floor(Math.log10(raw));
  const unit = [1, 2, 2.5, 5, 10].map((m) => m * power).find((m) => m >= raw) ?? 10 * power;
  const top = Math.ceil(max / unit) * unit;
  const ticks: number[] = [];
  for (let v = 0; v <= top + unit / 2; v += unit) ticks.push(Math.round(v * 1000) / 1000);
  return ticks;
}

/** 1,200 -> "1,200", 12,400 -> "12K", for axis ticks. */
export function axisNumber(n: number, top: number): string {
  if (top < 10_000) return count(n);
  return `${Math.round(n / 1000)}K`;
}

/** Share of a whole, as a width for a bar (0 to 100). */
export function share(value: number, max: number): number {
  return max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
}

const NAMES: Record<string, string> = {
  direct: "Direct visits",
  search: "Search",
  social: "Social media",
  email: "Email",
  paid: "Paid adverts",
  referral: "Other websites",
  whatsapp: "WhatsApp",
  youtube: "YouTube",
  tiktok: "TikTok",
  linkedin: "LinkedIn",
  instagram: "Instagram",
  facebook: "Facebook",
  google: "Google",
  bing: "Bing",
  x: "X",
  mobile: "Phone",
  tablet: "Tablet",
  desktop: "Computer",
  unknown: "Not known",
};

/** A source, channel or device as people say it. */
export function sourceName(name: string | null | undefined): string {
  if (!name) return "Not known";
  return NAMES[name] ?? name.charAt(0).toUpperCase() + name.slice(1);
}

const COUNTRIES: Record<string, string> = {
  GH: "Ghana",
  NG: "Nigeria",
  GB: "United Kingdom",
  US: "United States",
  CI: "Côte d'Ivoire",
  TG: "Togo",
  KE: "Kenya",
  ZA: "South Africa",
  CA: "Canada",
  DE: "Germany",
};

export function countryName(code: string | null | undefined): string {
  if (!code || code === "unknown") return "Not known";
  return COUNTRIES[code.toUpperCase()] ?? code.toUpperCase();
}

export const STEP_LABEL: Record<string, string> = {
  viewed: "Opened the booking form",
  started: "Started filling it in",
  submitted: "Sent it",
};

export const SEVERITY_LABEL: Record<string, string> = {
  critical: "Needs action",
  warning: "Worth a look",
  good: "Going well",
  info: "Good to know",
};

const FIELD_LABEL: Record<string, string> = {
  name: "Name",
  email: "Email",
  phone: "Phone",
  service: "Service",
  budget: "Budget",
  budget_band: "Budget",
  preferred_date: "Date",
  location: "Location",
  message: "Message",
  details: "Project details",
  organisation: "Organisation",
};

export function fieldName(field: string | null | undefined): string {
  if (!field) return "Not known";
  return FIELD_LABEL[field] ?? (field.charAt(0).toUpperCase() + field.slice(1)).replaceAll("_", " ");
}

/** The analytics views the backend exports as CSV. */
export const EXPORT_VIEWS = ["overview", "acquisition", "content", "funnel", "engagement", "enquiries", "customers"] as const;
export type ExportView = (typeof EXPORT_VIEWS)[number];
