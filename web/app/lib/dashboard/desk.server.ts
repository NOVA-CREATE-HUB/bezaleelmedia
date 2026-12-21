import { z } from "zod";

import { staffGet } from "~/lib/api/staff.server";
import type { Staff } from "~/lib/auth/session.server";

import { enquiryStats, newestEnquiries, type EnquiryStats } from "./enquiries.server";
import { when } from "./format";

/*
 * What each role's dashboard shows, from the staff API's content lists
 * (dashboard-api.md §4). Every list takes ?status= and returns a count, so
 * the numbers are real before the backend's overview endpoint exists; when it
 * lands, this file is the one place that changes.
 *
 * Each list is fetched on its own. If one fails, its section says so and the
 * rest of the page still works.
 */

export const STATUSES = ["draft", "in_review", "published"] as const;
export type Status = (typeof STATUSES)[number];

const CONTENT = [
  { path: "/dashboard/projects/", label: "Project" },
  { path: "/dashboard/services/", label: "Service" },
  { path: "/dashboard/pages/", label: "Page" },
  { path: "/dashboard/posts/", label: "Post" },
  { path: "/dashboard/testimonials/", label: "Testimonial" },
] as const;

const itemSchema = z.object({
  id: z.number(),
  title: z.string().optional(),
  // Testimonials have no title: the quote and its author stand in.
  author_name: z.string().optional(),
  status: z.string(),
  updated_at: z.string(),
  updated_by_name: z.string().optional().default(""),
});

const listSchema = z.object({ count: z.number(), results: z.array(itemSchema) });

export type WorkItem = {
  key: string;
  type: string;
  title: string;
  status: string;
  updated: string;
  by: string;
};

/** `failed` names the lists that couldn't load; `allFailed` means none did. */
export type WorkList = { count: number; items: WorkItem[]; failed: string[]; allFailed: boolean };

/** How many of each status to list on the dashboard. */
const LIST_SIZE = 6;

async function byStatus(staff: Staff, status: Status, now: Date): Promise<WorkList> {
  const replies = await Promise.allSettled(
    CONTENT.map((type) =>
      staffGet(staff, `${type.path}?status=${status}&ordering=-updated_at&page_size=${LIST_SIZE}`, listSchema),
    ),
  );

  let count = 0;
  const failed: string[] = [];
  const merged: { at: string; item: WorkItem }[] = [];
  replies.forEach((reply, i) => {
    const type = CONTENT[i];
    if (reply.status === "rejected") {
      console.error(`[dashboard] ${type.label} list failed:`, reply.reason);
      failed.push(`${type.label.toLowerCase()}s`);
      return;
    }
    count += reply.value.count;
    for (const row of reply.value.results) {
      merged.push({
        at: row.updated_at,
        item: {
          key: `${type.label}-${row.id}`,
          type: type.label,
          title: row.title?.trim() || (row.author_name ? `Testimonial from ${row.author_name}` : "Untitled"),
          status: row.status,
          updated: when(row.updated_at, now),
          by: row.updated_by_name,
        },
      });
    }
  });

  merged.sort((a, b) => b.at.localeCompare(a.at));
  return {
    count,
    items: merged.slice(0, LIST_SIZE).map((m) => m.item),
    failed,
    allFailed: failed.length === CONTENT.length,
  };
}

async function missingAlt(staff: Staff): Promise<number | null> {
  try {
    const page = await staffGet(staff, "/dashboard/media/?missing_alt=true&page_size=1", z.object({ count: z.number() }));
    return page.count;
  } catch (error) {
    console.error("[dashboard] media count failed:", error);
    return null;
  }
}

const settingsSchema = z.object({
  site_name: z.string().default(""),
  tagline: z.string().default(""),
  contact_email: z.string().default(""),
  contact_phone: z.string().default(""),
  whatsapp_number: z.string().default(""),
  address: z.string().default(""),
});

export type SiteDetails = z.infer<typeof settingsSchema>;

async function siteDetails(staff: Staff): Promise<SiteDetails | null> {
  if (!staff.me.permissions.can_manage_settings) return null;
  try {
    return await staffGet(staff, "/dashboard/settings/", settingsSchema);
  } catch (error) {
    console.error("[dashboard] settings failed:", error);
    return null;
  }
}

export type EnquiryRow = {
  id: number;
  reference: string;
  name: string;
  about: string;
  status: string;
  received: string;
};

/** New enquiries for the overview: the inbox's numbers and the newest few. Null if they didn't load. */
export type DeskEnquiries = { stats: EnquiryStats; newest: EnquiryRow[] } | null;

async function deskEnquiries(staff: Staff, now: Date): Promise<DeskEnquiries> {
  try {
    const [stats, newest] = await Promise.all([enquiryStats(staff), newestEnquiries(staff)]);
    return {
      stats,
      newest: newest.results.map((e) => ({
        id: e.id,
        reference: e.reference,
        name: e.name,
        about: e.service_title || e.kind_label || "Enquiry",
        status: e.status,
        received: when(e.created_at, now),
      })),
    };
  } catch (error) {
    console.error("[dashboard] enquiries failed:", error);
    return null;
  }
}

export type Desk = {
  draft: WorkList;
  in_review: WorkList;
  published: WorkList;
  missingAlt: number | null;
  site: SiteDetails | null;
  enquiries: DeskEnquiries;
};

export async function loadDesk(staff: Staff, now = new Date()): Promise<Desk> {
  const [draft, inReview, published, alt, site, enquiries] = await Promise.all([
    byStatus(staff, "draft", now),
    byStatus(staff, "in_review", now),
    byStatus(staff, "published", now),
    missingAlt(staff),
    siteDetails(staff),
    deskEnquiries(staff, now),
  ]);
  return { draft, in_review: inReview, published, missingAlt: alt, site, enquiries };
}
