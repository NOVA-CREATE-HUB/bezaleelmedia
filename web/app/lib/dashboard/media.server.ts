import { z } from "zod";

import { apiUrl } from "~/lib/api/client.server";
import { imageSchema } from "~/lib/api/schemas";
import { staffGet, staffSend } from "~/lib/api/staff.server";
import type { Staff } from "~/lib/auth/session.server";
import { env } from "~/lib/env.server";

import { firstMessage, mediaApiQuery, type MediaFilters } from "./media";

/*
 * The media library and videos (dashboard-api.md §5): MediaAssetViewSet,
 * CollectionViewSet, VideoViewSet and the upload flow in
 * Bezaleel-Media-Backend/apps/media_library.
 */

const text = z
  .string()
  .nullish()
  .transform((v) => v ?? "");

/** The dashboard's asset shape (MediaAssetSerializer). */
export const assetSchema = z.object({
  id: z.number(),
  kind: z.string(),
  url: text,
  // Only images that have been processed have renditions.
  image: imageSchema.nullable().catch(null),
  title: text,
  alt_text: text,
  is_decorative: z.boolean().default(false),
  caption: text,
  credit: text,
  licence: text,
  collection: z.number().nullable().default(null),
  tags: z.array(z.string()).default([]),
  width: z.number().nullable().default(null),
  height: z.number().nullable().default(null),
  focal_point: z.object({ x: z.number(), y: z.number() }).nullable().default(null),
  file_size: z.number().default(0),
  mime_type: text,
  is_demo: z.boolean().default(false),
  uploaded_by_name: text,
  created_at: z.string(),
  updated_at: z.string(),
});
export type Asset = z.infer<typeof assetSchema>;

const page = <T extends z.ZodType>(item: T) =>
  z.object({
    count: z.number(),
    next: z.string().nullable().optional(),
    previous: z.string().nullable().optional(),
    results: z.array(item),
  });

export const collectionSchema = z.object({ id: z.number(), name: z.string(), slug: text, asset_count: z.number().default(0) });
export type Collection = z.infer<typeof collectionSchema>;

export const usageSchema = z.object({ type: z.string(), id: z.number(), title: text, field: text });

/** VideoDashboardSerializer. */
export const videoSchema = z.object({
  id: z.number(),
  title: z.string(),
  provider: text,
  url: text,
  embed_url: text,
  file: z.number().nullable().default(null),
  poster: z.number().nullable().default(null),
  poster_image: imageSchema.nullable().catch(null),
  duration_seconds: z.number().nullable().default(null),
  is_showreel: z.boolean().default(false),
  showreel_order: z.number().default(0),
  is_main_showreel: z.boolean().default(false),
  is_demo: z.boolean().default(false),
  created_at: z.string(),
  updated_at: z.string(),
});
export type VideoItem = z.infer<typeof videoSchema>;

export const MEDIA_PAGE_SIZE = 24;

export function listMedia(staff: Staff, filters: MediaFilters) {
  return staffGet(staff, `/dashboard/media/?${mediaApiQuery(filters, MEDIA_PAGE_SIZE)}`, page(assetSchema));
}

export async function countMissingAlt(staff: Staff): Promise<number | null> {
  try {
    return (await staffGet(staff, "/dashboard/media/?missing_alt=true&page_size=1", z.object({ count: z.number() }))).count;
  } catch (error) {
    console.error("[media] missing alt count failed:", error);
    return null;
  }
}

export function getAsset(staff: Staff, id: number) {
  return staffGet(staff, `/dashboard/media/${id}/`, assetSchema);
}

export async function assetUsages(staff: Staff, id: number) {
  try {
    return await staffGet(staff, `/dashboard/media/${id}/usages/`, z.array(usageSchema));
  } catch (error) {
    console.error("[media] usages failed:", error);
    return null;
  }
}

/** Collections are few and unpaginated; a failure leaves the filter empty, not the page broken. */
export async function listCollections(staff: Staff): Promise<Collection[]> {
  try {
    return await staffGet(staff, "/dashboard/collections/", z.array(collectionSchema));
  } catch (error) {
    console.error("[media] collections failed:", error);
    return [];
  }
}

export type Option = { id: number; label: string };

async function options(staff: Staff, kind: "image" | "video", noun: string): Promise<Option[]> {
  try {
    const list = await staffGet(staff, `/dashboard/media/?kind=${kind}&page_size=200`, page(assetSchema));
    return list.results.map((a) => ({ id: a.id, label: a.title || `${noun} ${a.id}` }));
  } catch (error) {
    console.error(`[media] ${kind} list failed:`, error);
    return [];
  }
}

/** Images for a poster picker, newest first. */
export const pickableImages = (staff: Staff) => options(staff, "image", "Image");
/** Uploaded video files a Video can play instead of a YouTube or Vimeo link. */
export const pickableVideoFiles = (staff: Staff) => options(staff, "video", "Video file");

export function listVideos(staff: Staff, query: string) {
  return staffGet(staff, `/dashboard/videos/?${query}`, page(videoSchema));
}

export function getVideo(staff: Staff, id: number) {
  return staffGet(staff, `/dashboard/videos/${id}/`, videoSchema);
}

/* ---------- Sending changes ---------- */

export type Reply = { status: number; body: unknown };

const UNREACHABLE = "We couldn't reach the studio server. Nothing was changed.";

/** staffSend, but a network failure comes back as a 503 reply instead of throwing. */
export async function send(staff: Staff, method: "POST" | "PATCH" | "DELETE", path: string, body?: unknown): Promise<Reply> {
  try {
    return await staffSend(staff, method, path, body);
  } catch (error) {
    console.error(`[media] ${method} ${path} unreachable:`, error);
    return { status: 503, body: { detail: UNREACHABLE } };
  }
}

/**
 * POST media/ as multipart (the "direct" upload, used whenever the backend
 * has no bucket). staffSend only speaks JSON, so this sends the form itself,
 * with more time than the usual API timeout.
 */
export async function sendMultipart(staff: Staff, path: string, form: FormData): Promise<Reply> {
  try {
    const response = await fetch(apiUrl(path), {
      method: "POST",
      headers: { Accept: "application/json", Authorization: `Bearer ${staff.access}` },
      body: form,
      signal: AbortSignal.timeout(Math.max(env.API_TIMEOUT_MS, 60_000)),
    });
    return { status: response.status, body: await response.json().catch(() => null) };
  } catch (error) {
    console.error(`[media] upload to ${path} unreachable:`, error);
    return { status: 503, body: { detail: UNREACHABLE } };
  }
}

export type FormErrors = Record<string, string | undefined>;

/**
 * Field errors from a failed reply, by field name, plus `form`: one sentence
 * for the whole form (a 403, a 409, or an error on a field the form doesn't
 * show, such as "file").
 */
export function errorsFrom(reply: Reply, fields: string[], fallback: string): FormErrors {
  const body = (reply.body ?? {}) as Record<string, unknown>;
  const errors: FormErrors = {};
  for (const f of fields) errors[f] = firstMessage(body[f]);
  const known = fields.some((f) => errors[f]);
  const general = firstMessage(body.non_field_errors) ?? firstMessage(body.detail);
  if (reply.status === 403) errors.form = general ?? "Your role doesn't allow this.";
  else if (general) errors.form = general;
  else if (!known) {
    const rest = Object.entries(body)
      .filter(([k]) => !fields.includes(k))
      .map(([, v]) => firstMessage(v))
      .find(Boolean);
    errors.form = rest ?? fallback;
  }
  return errors;
}

/** The fields staff edit on an asset, from a submitted form. */
export function assetPatch(form: FormData) {
  const fx = String(form.get("focal_x") ?? "");
  const fy = String(form.get("focal_y") ?? "");
  const collection = String(form.get("collection") ?? "");
  return {
    title: String(form.get("title") ?? "").trim(),
    alt_text: String(form.get("alt_text") ?? "").trim(),
    is_decorative: form.get("is_decorative") === "on",
    caption: String(form.get("caption") ?? "").trim(),
    credit: String(form.get("credit") ?? "").trim(),
    licence: String(form.get("licence") ?? "").trim(),
    collection: collection ? Number(collection) : null,
    focal_point: fx && fy ? { x: Number(fx), y: Number(fy) } : null,
  };
}

export function idParam(value: string | undefined): number | null {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}
