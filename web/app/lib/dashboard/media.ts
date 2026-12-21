/*
 * Plain helpers for the media library and videos screens. No server code
 * here, so the pages and their tests can use them in the browser too.
 */

export const MEDIA_KINDS = ["image", "document", "video"] as const;
export type MediaKind = (typeof MEDIA_KINDS)[number];

export const KIND_LABEL: Record<MediaKind, string> = {
  image: "Image",
  document: "Document",
  video: "Video file",
};

export const KIND_FILTER_LABEL: Record<MediaKind, string> = {
  image: "Images",
  document: "Documents",
  video: "Video files",
};

export function kindLabel(kind: string): string {
  return KIND_LABEL[kind as MediaKind] ?? "File";
}

/** What the backend accepts (uploads.py RULES), for the file picker and the hint. */
export const ACCEPT = ".jpg,.jpeg,.png,.webp,.pdf,.docx,.mp4,.webm";
export const ACCEPT_HINT = "JPG, PNG or WebP images up to 15 MB, PDF or Word documents up to 20 MB, MP4 or WebM videos up to 60 MB.";

/** The kind a chosen file uploads as, from its type or name. */
export function kindForFile(type: string, name: string): MediaKind {
  const ext = name.toLowerCase().split(".").pop() ?? "";
  if (type.startsWith("video/") || ext === "mp4" || ext === "webm") return "video";
  if (type === "application/pdf" || ext === "pdf" || ext === "docx" || type.includes("wordprocessingml")) return "document";
  return "image";
}

/** 5427 → "5 KB", 2_400_000 → "2.3 MB". */
export function fileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "Unknown size";
  if (bytes < 1024) return `${bytes} bytes`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** An image needs alt text unless it is marked decorative. */
export function missingAlt(asset: { kind: string; alt_text: string; is_decorative: boolean }): boolean {
  return asset.kind === "image" && !asset.is_decorative && !asset.alt_text.trim();
}

/** "weddings, Kumasi ,, crew" → ["weddings", "Kumasi", "crew"], without repeats. */
export function parseTags(value: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of value.split(",")) {
    const tag = raw.trim().slice(0, 40);
    const key = tag.toLowerCase();
    if (tag && !seen.has(key)) {
      seen.add(key);
      out.push(tag);
    }
  }
  return out;
}

/* ---------- Focal point ---------- */

export type Focal = { x: number; y: number };

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
/** Two decimals are plenty for a crop, and keep the form values short. */
const round2 = (v: number) => Math.round(v * 100) / 100;

/** Where a click landed on the picture, as 0..1 from the top left. */
export function focalFromClick(clientX: number, clientY: number, rect: { left: number; top: number; width: number; height: number }): Focal {
  if (rect.width <= 0 || rect.height <= 0) return { x: 0.5, y: 0.5 };
  return {
    x: round2(clamp01((clientX - rect.left) / rect.width)),
    y: round2(clamp01((clientY - rect.top) / rect.height)),
  };
}

/** Arrow keys move the point 5% (Shift: 1%); Home/End go to the edges. Null for other keys. */
export function focalFromKey(focal: Focal, key: string, fine = false): Focal | null {
  const step = fine ? 0.01 : 0.05;
  const move = (x: number, y: number): Focal => ({ x: round2(clamp01(x)), y: round2(clamp01(y)) });
  switch (key) {
    case "ArrowLeft":
      return move(focal.x - step, focal.y);
    case "ArrowRight":
      return move(focal.x + step, focal.y);
    case "ArrowUp":
      return move(focal.x, focal.y - step);
    case "ArrowDown":
      return move(focal.x, focal.y + step);
    case "Home":
      return move(0, focal.y);
    case "End":
      return move(1, focal.y);
    default:
      return null;
  }
}

/** The point in words, for screen readers and the caption under the picture. */
export function focalWords(focal: Focal | null): string {
  if (!focal) return "Not set. Crops keep the middle of the picture.";
  const across = focal.x < 0.34 ? "left" : focal.x > 0.66 ? "right" : "centre";
  const down = focal.y < 0.34 ? "top" : focal.y > 0.66 ? "bottom" : "middle";
  const where = across === "centre" && down === "middle" ? "the centre" : `the ${down} ${across}`;
  return `Near ${where} (${Math.round(focal.x * 100)}% across, ${Math.round(focal.y * 100)}% down).`;
}

export function focalCss(focal: Focal | null): string {
  if (!focal) return "50% 50%";
  return `${Math.round(focal.x * 100)}% ${Math.round(focal.y * 100)}%`;
}

/* ---------- Where a file is used ---------- */

export type Usage = { type: string; id: number; title: string; field: string };

/*
 * usages/ names models as "app.model". Each maps to the words staff use and,
 * where the dashboard has an editor for it, a link there.
 */
const USAGE_TYPES: Record<string, { label: string; href?: (id: number) => string }> = {
  "media_library.video": { label: "Video", href: (id) => `/dashboard/videos/${id}` },
  "portfolio.project": { label: "Project", href: (id) => `/dashboard/content/projects/${id}` },
  "portfolio.projectimage": { label: "Project gallery" },
  "portfolio.projectvideo": { label: "Project video" },
  "services.service": { label: "Service", href: (id) => `/dashboard/content/services/${id}` },
  "pages.page": { label: "Page", href: (id) => `/dashboard/content/pages/${id}` },
  "clients.client": { label: "Client", href: (id) => `/dashboard/content/clients/${id}` },
  "clients.testimonial": { label: "Testimonial", href: (id) => `/dashboard/content/testimonials/${id}` },
  "common.homepage": { label: "Homepage", href: () => "/dashboard/home" },
  "common.sitesettings": { label: "Site settings", href: () => "/dashboard/settings" },
  "blog.post": { label: "Journal post", href: (id) => `/dashboard/content/posts/${id}` },
};

/** "cover_image" → "cover image", "body" → "page content". */
function fieldWords(field: string): string {
  if (field === "body" || field.startsWith("body")) return "in the page content";
  const words = field.replace(/_id$/, "").replace(/_/g, " ").trim();
  return words ? `as the ${words}` : "";
}

export function describeUsage(usage: Usage): { label: string; title: string; where: string; href: string | null } {
  const known = USAGE_TYPES[usage.type];
  const fallback = usage.type.split(".").pop()?.replace(/_/g, " ") ?? "Item";
  return {
    label: known?.label ?? fallback.charAt(0).toUpperCase() + fallback.slice(1),
    title: usage.title || "Untitled",
    where: fieldWords(usage.field),
    href: known?.href ? known.href(usage.id) : null,
  };
}

/* ---------- Library filters (the address bar is the source of truth) ---------- */

export type MediaFilters = { q: string; kind: string; collection: string; missingAlt: boolean; page: number };

export function readMediaFilters(url: URL): MediaFilters {
  const p = url.searchParams;
  const kind = p.get("kind") ?? "";
  const page = Number(p.get("page") ?? 1);
  return {
    q: (p.get("q") ?? "").trim().slice(0, 100),
    kind: (MEDIA_KINDS as readonly string[]).includes(kind) ? kind : "",
    collection: /^\d+$/.test(p.get("collection") ?? "") ? (p.get("collection") as string) : "",
    missingAlt: p.get("missing_alt") === "true",
    page: Number.isInteger(page) && page > 0 ? page : 1,
  };
}

/** The API query for these filters (dashboard-api.md §5). */
export function mediaApiQuery(f: MediaFilters, pageSize: number): string {
  const q = new URLSearchParams();
  if (f.q) q.set("search", f.q);
  if (f.kind) q.set("kind", f.kind);
  if (f.collection) q.set("collection", f.collection);
  if (f.missingAlt) q.set("missing_alt", "true");
  q.set("page", String(f.page));
  q.set("page_size", String(pageSize));
  return q.toString();
}

/** This page's address with some filters changed (page resets unless given). */
export function mediaHref(f: MediaFilters, change: Partial<MediaFilters> = {}): string {
  const next = { ...f, page: 1, ...change };
  const q = new URLSearchParams();
  if (next.q) q.set("q", next.q);
  if (next.kind) q.set("kind", next.kind);
  if (next.collection) q.set("collection", next.collection);
  if (next.missingAlt) q.set("missing_alt", "true");
  if (next.page > 1) q.set("page", String(next.page));
  const s = q.toString();
  return s ? `/dashboard/media?${s}` : "/dashboard/media";
}

/** The first message in a DRF error value: "x", ["x", "y"] or {x: [...]} → "x". */
export function firstMessage(value: unknown): string | undefined {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return firstMessage(value[0]);
  if (value && typeof value === "object") {
    for (const v of Object.values(value)) {
      const m = firstMessage(v);
      if (m) return m;
    }
  }
  return undefined;
}

/* ---------- Videos ---------- */

export const PROVIDER_LABEL: Record<string, string> = { youtube: "YouTube", vimeo: "Vimeo", file: "Uploaded file" };

/** 95 → "1:35", 3725 → "1:02:05". */
export function duration(seconds: number | null | undefined): string {
  if (!seconds || seconds < 0) return "";
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  const two = (n: number) => String(n).padStart(2, "0");
  return h ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`;
}

/** Moves one id up or down a list, for the showreel order. Unchanged if it can't move. */
export function moveId(ids: number[], id: number, direction: "up" | "down"): number[] {
  const i = ids.indexOf(id);
  const j = direction === "up" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= ids.length) return ids;
  const next = [...ids];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}
