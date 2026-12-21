import { z } from "zod";

import { staffGet } from "~/lib/api/staff.server";
import type { Staff } from "~/lib/auth/session.server";

import { ENQUIRY_KINDS, ENQUIRY_STATUSES, PAGE_SIZE } from "./enquiry-labels";

/*
 * The enquiries inbox (dashboard-api.md §7): GET/PATCH
 * /dashboard/enquiries/, /stats/ and /export/. Every staff role can read and
 * handle enquiries; only Publishers and Administrators can export them.
 * Customer details are read-only; staff change the status, the assignee and
 * the internal notes.
 */

export const enquirySchema = z.object({
  id: z.number(),
  reference: z.string(),
  kind: z.string(),
  kind_label: z.string().default(""),
  status: z.string(),
  status_label: z.string().default(""),
  name: z.string(),
  email: z.string(),
  phone: z.string().default(""),
  service: z.number().nullable().default(null),
  service_title: z.string().default(""),
  preferred_date: z.string().nullable().default(null),
  location: z.string().default(""),
  budget_label: z.string().default(""),
  budget_version: z.string().default(""),
  description: z.string().default(""),
  consent: z.boolean().default(false),
  assigned_to: z.number().nullable().default(null),
  assigned_to_name: z.string().default(""),
  internal_notes: z.string().default(""),
  is_demo: z.boolean().default(false),
  created_at: z.string(),
  updated_at: z.string(),
});

export type Enquiry = z.infer<typeof enquirySchema>;

const pageSchema = z.object({
  count: z.number(),
  next: z.string().nullable().default(null),
  previous: z.string().nullable().default(null),
  results: z.array(enquirySchema),
});

export const statsSchema = z.object({
  new: z.number(),
  in_progress: z.number(),
  this_week: z.number(),
  by_status: z.record(z.string(), z.number()).default({}),
  by_service: z.array(z.object({ service: z.string(), count: z.number() })).default([]),
});

export type EnquiryStats = z.infer<typeof statsSchema>;

/** The inbox's filters, read from the page address and passed on to the API. */
export type InboxFilters = { status: string; kind: string; q: string; page: number };

export function readFilters(url: URL): InboxFilters {
  const status = url.searchParams.get("status") ?? "";
  const kind = url.searchParams.get("kind") ?? "";
  const page = Number.parseInt(url.searchParams.get("page") ?? "1", 10);
  return {
    status: (ENQUIRY_STATUSES as readonly string[]).includes(status) ? status : "",
    kind: (ENQUIRY_KINDS as readonly string[]).includes(kind) ? kind : "",
    q: (url.searchParams.get("q") ?? "").trim().slice(0, 100),
    page: Number.isFinite(page) && page > 0 ? page : 1,
  };
}

/** The same filters as API query parameters (DRF: ?search= for text). */
export function apiQuery(filters: Omit<InboxFilters, "page">, extra: Record<string, string> = {}): string {
  const params = new URLSearchParams(extra);
  if (filters.status) params.set("status", filters.status);
  if (filters.kind) params.set("kind", filters.kind);
  if (filters.q) params.set("search", filters.q);
  return params.toString();
}

export async function listEnquiries(staff: Staff, filters: InboxFilters) {
  const query = apiQuery(filters, { page: String(filters.page), page_size: String(PAGE_SIZE) });
  return staffGet(staff, `/dashboard/enquiries/?${query}`, pageSchema);
}

export async function getEnquiry(staff: Staff, id: number) {
  return staffGet(staff, `/dashboard/enquiries/${id}/`, enquirySchema);
}

export async function enquiryStats(staff: Staff) {
  return staffGet(staff, "/dashboard/enquiries/stats/", statsSchema);
}

/** The newest enquiries that nobody has picked up yet, for the overview. */
export async function newestEnquiries(staff: Staff, size = 5) {
  return staffGet(staff, `/dashboard/enquiries/?status=new&page_size=${size}`, pageSchema);
}
