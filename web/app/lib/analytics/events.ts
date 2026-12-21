import { z } from "zod";

/*
 * Shared by the browser tracker, the /events route and the server-side page
 * view. Mirrors what the backend accepts (apps/analytics/collect.py): the
 * event types, the forms and field names, the outbound targets. Anything
 * else would be dropped there anyway, so we drop it here first.
 */

export const MAX_BATCH = 25;

export const EVENT_TYPES = [
  "page_view",
  "engaged_time",
  "scroll_depth",
  "impression",
  "cta_click",
  "nav_click",
  "card_click",
  "filter_used",
  "outbound_click",
  "share_click",
  "download",
  "video_play",
  "video_progress",
  "video_complete",
  "gallery_open",
  "gallery_image_view",
  "form_view",
  "form_start",
  "field_completed",
  "form_error",
  "form_submit",
  "form_abandon",
] as const;
export type EventType = (typeof EVENT_TYPES)[number];

export const CONTENT_TYPES = ["project", "service", "post", "page", "testimonial", "video", "client"] as const;
export type ContentType = (typeof CONTENT_TYPES)[number];

export const FORMS = ["booking", "contact", "register", "review", "message"] as const;

/** Field names the backend counts. Only the name ever leaves the browser, never the value. */
export const FORM_FIELDS = new Set([
  "kind", "name", "email", "phone", "service", "preferred_date", "location", "budget",
  "description", "consent", "organisation", "password",
]); // prettier-ignore

const short = (max: number) => z.string().max(max);
const scalar = z.union([z.string().max(120), z.number().finite(), z.boolean()]);

export const eventSchema = z.object({
  type: z.enum(EVENT_TYPES),
  path: short(300).optional(),
  occurred_at: z.iso.datetime({ offset: true }).optional(),
  referrer: short(500).optional(),
  utm_source: short(60).optional(),
  utm_medium: short(60).optional(),
  utm_campaign: short(100).optional(),
  content_type: z.enum(CONTENT_TYPES).optional(),
  object_id: z.number().int().positive().optional(),
  // A few flat keys at most; the backend keeps only the ones each type allows.
  value: z
    .record(z.string().max(30), scalar)
    .refine((v) => Object.keys(v).length <= 6)
    .optional(),
});
export type TrackEvent = z.infer<typeof eventSchema>;

export const batchSchema = z.object({ events: z.array(z.unknown()).min(1).max(MAX_BATCH) });

/**
 * The valid events of a batch from the browser. Invalid ones are dropped one
 * by one rather than failing the whole batch.
 */
export function validEvents(body: unknown): TrackEvent[] {
  const batch = batchSchema.safeParse(body);
  if (!batch.success) return [];
  const out: TrackEvent[] = [];
  for (const raw of batch.data.events) {
    const parsed = eventSchema.safeParse(raw);
    if (parsed.success) out.push(parsed.data);
  }
  return out;
}

/** UTM tags from a page address, trimmed to the backend's lengths. */
export function utmFrom(search: URLSearchParams): Pick<TrackEvent, "utm_source" | "utm_medium" | "utm_campaign"> {
  const out: Pick<TrackEvent, "utm_source" | "utm_medium" | "utm_campaign"> = {};
  const source = search.get("utm_source")?.trim();
  const medium = search.get("utm_medium")?.trim();
  const campaign = search.get("utm_campaign")?.trim();
  if (source) out.utm_source = source.slice(0, 60);
  if (medium) out.utm_medium = medium.slice(0, 60);
  if (campaign) out.utm_campaign = campaign.slice(0, 100);
  return out;
}

/**
 * The public pages we measure. Sign-in, the client portal, previews and the
 * dashboard are never tracked.
 */
const TRACKED = /^\/(?:about|services(?:\/[^/]+)?|portfolio(?:\/[^/]+)?|showreel|clients|journal(?:\/[^/]+)?|book|contact)?\/?$/;
export function isTrackedPath(path: string): boolean {
  return TRACKED.test(path);
}

const SOCIAL: Array<[RegExp, string]> = [
  [/(^|\.)(wa\.me|whatsapp\.com)$/, "whatsapp"],
  [/(^|\.)instagram\.com$/, "instagram"],
  [/(^|\.)(youtube\.com|youtu\.be)$/, "youtube"],
  [/(^|\.)(facebook\.com|fb\.me)$/, "facebook"],
  [/(^|\.)(x\.com|twitter\.com)$/, "x"],
  [/(^|\.)tiktok\.com$/, "tiktok"],
  [/(^|\.)(linkedin\.com|lnkd\.in)$/, "linkedin"],
  [/(^|\.)vimeo\.com$/, "vimeo"],
  [/(^|\.)(maps\.google\.[a-z.]+|maps\.app\.goo\.gl|goo\.gl)$/, "map"],
];

/**
 * Which outside channel a link leads to (WhatsApp, phone, email, a social
 * network, a map), or null when it stays on our site.
 */
export function outboundTarget(href: string, ownHost: string): string | null {
  const lower = href.trim().toLowerCase();
  if (lower.startsWith("tel:")) return "phone";
  if (lower.startsWith("mailto:")) return "email";
  if (lower.startsWith("whatsapp:")) return "whatsapp";
  let url: URL;
  try {
    url = new URL(href, `https://${ownHost}`);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  const host = url.hostname.replace(/^www\./, "");
  if (host === ownHost.replace(/^www\./, "").split(":")[0]) return null;
  if (host === "google.com" && url.pathname.startsWith("/maps")) return "map";
  for (const [pattern, name] of SOCIAL) if (pattern.test(host)) return name;
  return "other";
}

/**
 * Data attributes that make a card count when seen and clicked. Nothing when
 * the API gave no id, because the backend can't count a card it can't name.
 */
export function trackCard(type: ContentType, id: number | undefined, position?: number): Record<string, string> {
  if (!id) return {};
  const attrs: Record<string, string> = { "data-track-impression": "", "data-track-type": type, "data-track-id": String(id) };
  if (position !== undefined) attrs["data-track-position"] = String(position);
  return attrs;
}
