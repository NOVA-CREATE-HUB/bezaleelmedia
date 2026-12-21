import { data } from "react-router";
import { z } from "zod";

import { ApiError } from "~/lib/api/client.server";
import { staffGet, staffSend } from "~/lib/api/staff.server";
import type { Staff } from "~/lib/auth/session.server";

import {
  LIST_PAGE_SIZE,
  TYPES,
  editorValues,
  fieldErrors,
  imageIdsIn,
  isContentType,
  itemName,
  sourcesOf,
  type ContentType,
  type MediaChoice,
  type Option,
  type OptionSource,
  type TypeDef,
} from "./content";
import { when } from "./format";

/*
 * Calls behind the content screens: /dashboard/{type}/ lists, one item's
 * editable shape, the workflow actions and the picker lists
 * (dashboard-api.md §4). Everything goes through staffGet/staffSend with
 * the token requireStaff handed back.
 */

/** The :type in the address, or a 404 page. */
export function typeFrom(value: string | undefined): TypeDef {
  if (!isContentType(value)) throw data("Not found", { status: 404 });
  return TYPES[value];
}

/** The :id in the address, or a 404 page. */
export function idFrom(value: string | undefined): number {
  const id = Number(value);
  if (!Number.isInteger(id) || id < 1) throw data("Not found", { status: 404 });
  return id;
}

const renditions = z.array(z.object({ width: z.number(), url: z.string() })).default([]);

const rowSchema = z
  .object({
    id: z.number(),
    status: z.string().optional(),
    updated_at: z.string().optional(),
    updated_by_name: z.string().optional().default(""),
    is_demo: z.boolean().optional().default(false),
    from_customer: z.boolean().optional(),
    path: z.string().optional(),
    quote: z.string().optional(),
    summary: z.string().nullable().optional(),
    excerpt: z.string().nullable().optional(),
    sector: z.string().optional(),
    cover_image: z.object({ renditions }).nullable().optional(),
    logo_image: z.object({ renditions }).nullable().optional(),
    photo_image: z.object({ renditions }).nullable().optional(),
  })
  .passthrough();

const listSchema = z.object({
  count: z.number(),
  next: z.string().nullable().optional(),
  previous: z.string().nullable().optional(),
  results: z.array(rowSchema),
});

export type ContentRow = {
  id: number;
  name: string;
  status: string | null;
  detail: string;
  updated: string;
  thumb: string | null;
  demo: boolean;
  fromCustomer: boolean;
};

type Row = z.infer<typeof rowSchema>;

function thumbOf(row: Row): string | null {
  const image = row.cover_image ?? row.logo_image ?? row.photo_image;
  return image?.renditions[0]?.url ?? null;
}

function detailOf(def: TypeDef, row: Row): string {
  if (def.type === "pages") return row.path ?? "";
  if (def.type === "testimonials") {
    const quote = (row.quote ?? "").trim();
    return quote.length > 90 ? `"${quote.slice(0, 88).trimEnd()}…"` : quote ? `"${quote}"` : "";
  }
  if (def.type === "clients") return row.sector ?? "";
  if (def.type === "posts") {
    const excerpt = (row.excerpt ?? "").trim();
    return excerpt.length > 90 ? `${excerpt.slice(0, 88).trimEnd()}…` : excerpt;
  }
  return "";
}

export function toRow(def: TypeDef, row: Row, now: Date): ContentRow {
  return {
    id: row.id,
    name: itemName(def, row),
    status: row.status ?? null,
    detail: detailOf(def, row),
    updated: row.updated_at
      ? `Updated ${when(row.updated_at, now)}${row.updated_by_name ? ` by ${row.updated_by_name}` : ""}`
      : "",
    thumb: thumbOf(row),
    demo: row.is_demo,
    fromCustomer: Boolean(row.from_customer),
  };
}

export type ListFilters = { status: string; q: string; page: number };

export function readListFilters(url: URL, def: TypeDef): ListFilters {
  const status = url.searchParams.get("status") ?? "";
  const page = Number(url.searchParams.get("page") ?? 1);
  return {
    status: def.workflow && ["draft", "in_review", "published"].includes(status) ? status : "",
    q: (url.searchParams.get("q") ?? "").trim().slice(0, 100),
    page: Number.isInteger(page) && page > 0 ? page : 1,
  };
}

export async function listContent(staff: Staff, def: TypeDef, filters: ListFilters) {
  const params = new URLSearchParams({ page_size: String(LIST_PAGE_SIZE) });
  // Clients have a hand-set order; everything else shows the latest work first.
  params.set("ordering", def.type === "clients" ? "order" : "-updated_at");
  if (filters.status) params.set("status", filters.status);
  if (filters.q) params.set("search", filters.q);
  if (filters.page > 1) params.set("page", String(filters.page));
  return staffGet(staff, `/dashboard/${def.type}/?${params}`, listSchema);
}

/** How many items each status tab holds, for the tab labels. Null where a count failed. */
export async function statusCounts(staff: Staff, def: TypeDef, q: string): Promise<Record<string, number | null>> {
  if (!def.workflow) return {};
  const statuses = ["", "draft", "in_review", "published"];
  const replies = await Promise.allSettled(
    statuses.map((s) => {
      const params = new URLSearchParams({ page_size: "1" });
      if (s) params.set("status", s);
      if (q) params.set("search", q);
      return staffGet(staff, `/dashboard/${def.type}/?${params}`, z.object({ count: z.number() }));
    }),
  );
  return Object.fromEntries(statuses.map((s, i) => [s, replies[i].status === "fulfilled" ? replies[i].value.count : null]));
}

/* ---------- One item ---------- */

const itemSchema = z
  .object({
    id: z.number(),
    status: z.string().optional(),
    updated_at: z.string().optional(),
    updated_by_name: z.string().optional().default(""),
    is_demo: z.boolean().optional().default(false),
    from_customer: z.boolean().optional(),
    slug: z.string().optional(),
  })
  .passthrough();

export type Item = z.infer<typeof itemSchema>;

export async function getItem(staff: Staff, def: TypeDef, id: number): Promise<Item> {
  try {
    return await staffGet(staff, `/dashboard/${def.type}/${id}/`, itemSchema);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) throw data("Not found", { status: 404 });
    throw error;
  }
}

/* ---------- Pickers ---------- */

const optionRow = z.object({ id: z.number(), title: z.string().optional(), name: z.string().optional() }).passthrough();
const optionList = z.object({ results: z.array(optionRow) });

const SOURCE_PATH: Record<OptionSource, string> = {
  services: "/dashboard/services/?ordering=order&page_size=200",
  clients: "/dashboard/clients/?ordering=order&page_size=200",
  projects: "/dashboard/projects/?ordering=title&page_size=200",
  videos: "/dashboard/videos/?page_size=200",
};

export type Options = Partial<Record<OptionSource, Option[] | null>>;

/** The lists behind the editor's pickers. A list that fails is null, and its picker says so. */
export async function loadOptions(staff: Staff, def: TypeDef): Promise<Options> {
  const sources = sourcesOf(def);
  const replies = await Promise.allSettled(sources.map((s) => staffGet(staff, SOURCE_PATH[s], optionList)));
  const out: Options = {};
  sources.forEach((source, i) => {
    const reply = replies[i];
    if (reply.status === "rejected") {
      console.error(`[content] ${source} options failed:`, reply.reason);
      out[source] = null;
      return;
    }
    out[source] = reply.value.results.map((r) => ({
      id: r.id,
      label: (r.title ?? r.name ?? "").trim() || `Untitled ${source.replace(/s$/, "")}`,
    }));
  });
  return out;
}

/* ---------- Images ---------- */

export const mediaSchema = z
  .object({
    id: z.number(),
    kind: z.string().optional(),
    title: z.string().optional().default(""),
    alt_text: z.string().optional().default(""),
    is_decorative: z.boolean().optional().default(false),
    url: z.string().optional().default(""),
    image: z.object({ renditions }).nullable().optional(),
  })
  .passthrough();

export function toChoice(m: z.infer<typeof mediaSchema>): MediaChoice {
  return {
    id: m.id,
    title: m.title || `Image ${m.id}`,
    alt: m.is_decorative ? "" : m.alt_text,
    thumb: m.image?.renditions[0]?.url ?? (m.url || null),
    missingAlt: !m.is_decorative && !m.alt_text.trim(),
  };
}

/** Thumbnails for the images an item uses. An image that has gone is left out. */
export async function loadImages(staff: Staff, ids: number[]): Promise<Record<number, MediaChoice>> {
  const replies = await Promise.allSettled(ids.map((id) => staffGet(staff, `/dashboard/media/${id}/`, mediaSchema)));
  const out: Record<number, MediaChoice> = {};
  replies.forEach((reply) => {
    if (reply.status === "fulfilled") out[reply.value.id] = toChoice(reply.value);
  });
  return out;
}

/* ---------- The editor's page data ---------- */

export type EditorData = {
  type: ContentType;
  id: number | null;
  status: string | null;
  values: Record<string, unknown>;
  version: string;
  updated: string;
  demo: boolean;
  fromCustomer: boolean;
  slug: string;
  options: Options;
  images: Record<number, MediaChoice>;
  can: { publish: boolean; delete: boolean };
  /** An Editor looking at live work: they can read it, not change it. */
  readOnly: boolean;
};

export async function loadEditor(staff: Staff, def: TypeDef, item: Item | null, values: Record<string, unknown>): Promise<EditorData> {
  const [options, images] = await Promise.all([loadOptions(staff, def), loadImages(staff, imageIdsIn(def, values))]);
  const status = item?.status ?? (item ? null : def.workflow ? "draft" : null);
  const canPublish = staff.me.permissions.can_publish;
  return {
    type: def.type,
    id: item?.id ?? null,
    status,
    values,
    version: item?.updated_at ?? "new",
    updated: item?.updated_at ? `${when(item.updated_at)}${item.updated_by_name ? ` by ${item.updated_by_name}` : ""}` : "",
    demo: item?.is_demo ?? false,
    fromCustomer: Boolean(item?.from_customer),
    slug: item?.slug ?? "",
    options,
    images,
    can: { publish: canPublish, delete: staff.me.permissions.can_delete },
    readOnly: def.workflow && status === "published" && !canPublish,
  };
}

export function valuesOf(def: TypeDef, item: Item): Record<string, unknown> {
  return editorValues(def, item);
}

/* ---------- Saving and the workflow ---------- */

export type ActionResult =
  | { ok: true; message: string; previewUrl?: string }
  | { ok: false; message: string; errors: Record<string, string>; checklist: string[] };

const UNREACHABLE = "We couldn't reach the studio server. Nothing was changed.";

const first = (value: unknown): string | undefined =>
  Array.isArray(value) && typeof value[0] === "string" ? value[0] : typeof value === "string" ? value : undefined;

/** A failed reply as the page shows it: field errors, a go-live checklist, or one sentence. */
export function failure(reply: { status: number; body: unknown }, fallback: string): ActionResult {
  const body = (reply.body ?? {}) as Record<string, unknown>;
  if (reply.status === 403) {
    return { ok: false, message: first(body.detail) ?? "Your role doesn't allow this action.", errors: {}, checklist: [] };
  }
  if (reply.status === 409) {
    return { ok: false, message: first(body.detail) ?? fallback, errors: {}, checklist: [] };
  }
  if (reply.status === 400) {
    const errors = fieldErrors(body);
    const checklist = Array.isArray(body.non_field_errors) ? body.non_field_errors.map(String) : [];
    delete errors.non_field_errors;
    const detail = errors.detail;
    delete errors.detail;
    return {
      ok: false,
      message: detail ?? (Object.keys(errors).length ? "Some details need fixing. Check the fields marked below." : fallback),
      errors,
      checklist,
    };
  }
  if (reply.status === 404) return { ok: false, message: "This item no longer exists.", errors: {}, checklist: [] };
  return { ok: false, message: fallback, errors: {}, checklist: [] };
}

export async function send(
  staff: Staff,
  method: "POST" | "PATCH" | "DELETE",
  path: string,
  body?: unknown,
): Promise<{ status: number; body: unknown } | null> {
  try {
    return await staffSend(staff, method, path, body);
  } catch (error) {
    console.error(`[content] ${method} ${path} unreachable:`, error);
    return null;
  }
}

export function unreachable(): ActionResult {
  return { ok: false, message: UNREACHABLE, errors: {}, checklist: [] };
}

export const WORKFLOW_DONE: Record<string, string> = {
  save: "Saved.",
  submit: "Sent for review. A Publisher will check it before it goes live.",
  publish: "Published. It is live on the website now.",
  unpublish: "Taken off the website. It is a draft again.",
  reject: "Sent back as a draft, with your note.",
};

/** The preview link the backend signs, as an address on this site. */
export function previewAddress(body: unknown): string | null {
  const parsed = z.object({ url: z.string(), token: z.string() }).safeParse(body);
  if (!parsed.success) return null;
  let contentType: string | null;
  try {
    contentType = new URL(parsed.data.url).searchParams.get("content_type");
  } catch {
    return null;
  }
  if (!contentType) return null;
  return `/preview?${new URLSearchParams({ content_type: contentType, token: parsed.data.token })}`;
}

/* ---------- The review queue ---------- */

const REVIEWABLE: ContentType[] = ["projects", "services", "pages", "posts", "testimonials"];

export type ReviewRow = ContentRow & { type: ContentType; typeLabel: string; at: string };

export async function reviewQueue(staff: Staff, now = new Date()): Promise<{ rows: ReviewRow[]; failed: string[] }> {
  const replies = await Promise.allSettled(
    REVIEWABLE.map((t) => staffGet(staff, `/dashboard/${t}/?status=in_review&ordering=-updated_at&page_size=50`, listSchema)),
  );
  const rows: ReviewRow[] = [];
  const failed: string[] = [];
  replies.forEach((reply, i) => {
    const def = TYPES[REVIEWABLE[i]];
    if (reply.status === "rejected") {
      console.error(`[review] ${def.plural} failed:`, reply.reason);
      failed.push(def.plural.toLowerCase());
      return;
    }
    for (const r of reply.value.results) {
      rows.push({ ...toRow(def, r, now), type: def.type, typeLabel: def.label, at: r.updated_at ?? "" });
    }
  });
  // Oldest first: whatever has waited longest gets checked first.
  rows.sort((a, b) => a.at.localeCompare(b.at));
  return { rows, failed };
}
