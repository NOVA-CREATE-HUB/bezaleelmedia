import { z } from "zod";

import { staffGet } from "~/lib/api/staff.server";
import type { Staff } from "~/lib/auth/session.server";

import { apiQuery, type Period } from "./analytics";

/*
 * The staff analytics views (GET /dashboard/analytics/<view>/, every staff
 * role; see apps/analytics/views.py and queries.py). Each section of the page
 * loads on its own, so one failing view shows its own message and the rest
 * of the page still works.
 */

const num = z.coerce.number().catch(0);
const optNum = z.number().nullable().optional();
const label = z.string().nullable().optional().transform((v) => v ?? "");

const overviewSchema = z.object({
  metrics: z.array(
    z.object({ key: z.string(), value: num, previous: optNum, change: optNum }),
  ),
  series: z.array(z.object({ date: z.string(), visitors: num, page_views: num, enquiries: num })),
  on_site_now: num,
});

const breakdownRow = z.object({
  name: label,
  sessions: num,
  visitors: num.optional(),
  enquiries: num.optional(),
  bookings: num.optional(),
  conversion_rate: num.optional(),
});

const acquisitionSchema = z.object({
  channels: z.array(breakdownRow),
  sources: z.array(breakdownRow),
  devices: z.array(breakdownRow),
  countries: z.array(breakdownRow),
  campaigns: z.array(z.object({ name: label, sessions: num, conversion_rate: num })),
  landing_pages: z.array(z.object({ path: label, sessions: num, converted: num.optional() })),
});

const contentItem = z.object({
  type: z.string(),
  id: z.number().nullable(),
  title: label,
  views: num,
  impressions: num,
  clicks: num,
  click_through_rate: num,
  avg_session_engaged_seconds: num,
  video_completion_rate: num,
  enquiry_sessions: num,
});

const contentSchema = z.object({
  items: z.array(contentItem),
  content_that_converts: z.array(contentItem),
  scroll_depth: z.array(z.object({ percent: num, count: num })),
});

const funnelSchema = z.object({
  form: z.string(),
  steps: z.array(z.object({ step: z.string(), sessions: num, drop_off_rate: num.optional() })),
  fields: z.array(z.object({ field: label, sessions: num })),
  errors: z.array(z.object({ field: label, rule: label, count: num })),
  abandoned_at: z.array(z.object({ field: label, count: num })),
});

const countRow = z.object({ name: label, count: num, sessions: num.optional(), click_rate: num.optional() });

const engagementSchema = z.object({
  cta_clicks: z.array(countRow),
  outbound_clicks: z.array(countRow),
  filters_used: z.array(z.object({ filter: label, choice: z.unknown().transform((v) => (v == null ? "" : String(v))), count: num })),
  shares: z.array(countRow),
  downloads: z.array(countRow),
  video: z.object({ plays: num, completes: num }),
  gallery: z.object({ opens: num, images_viewed: num }),
});

const labelCount = z.object({ label, count: num });
const labelValue = z.object({ label, value: num, count: num });

const enquiriesSchema = z.object({
  total: num,
  by_kind: z.array(labelCount),
  by_service: z.array(labelCount),
  by_budget: z.array(labelCount),
  by_location: z.array(labelCount),
  by_source: z.array(labelCount),
  pipeline: z.array(z.object({ status: z.string(), count: num })),
  quote_rate: num,
  booking_rate: num,
  avg_lead_time_days: optNum,
  median_response_hours: optNum,
  quotes: z.object({ sent: num, accepted: num, win_rate: num, accepted_value: num }),
  accepted_value_by_service: z.array(labelValue),
  accepted_value_by_source: z.array(labelValue),
});

const customersSchema = z.object({
  signups: num,
  verified: num,
  repeat_customers: num,
  bookings_with_account: num,
  reviews_submitted: num,
  reviews_published: num,
});

const insightsSchema = z.object({
  cards: z.array(
    z.object({
      id: z.string(),
      severity: z.string(),
      title: z.string(),
      message: z.string(),
      action: z.string().nullable().optional().transform((v) => v ?? ""),
      metric: optNum,
    }),
  ),
});

const realtimeSchema = z.object({
  visitors: num,
  page_views: num,
  top_pages: z.array(z.object({ path: label, views: num })),
});

export type Overview = z.infer<typeof overviewSchema>;
export type Acquisition = z.infer<typeof acquisitionSchema>;
export type ContentStats = z.infer<typeof contentSchema>;
export type Funnel = z.infer<typeof funnelSchema>;
export type Engagement = z.infer<typeof engagementSchema>;
export type EnquiryStats = z.infer<typeof enquiriesSchema>;
export type CustomerStats = z.infer<typeof customersSchema>;
export type Insights = z.infer<typeof insightsSchema>;
export type Realtime = z.infer<typeof realtimeSchema>;

/** A section's data, or null when its view failed (logged on the server). */
export type Section<T> = T | null;

async function section<S extends z.ZodType>(staff: Staff, path: string, schema: S): Promise<z.infer<S> | null> {
  try {
    return await staffGet(staff, path, schema);
  } catch (error) {
    console.error(`[analytics] ${path} failed:`, error);
    return null;
  }
}

export async function loadAnalytics(staff: Staff, period: Period) {
  const q = apiQuery(period);
  const base = "/dashboard/analytics";
  const [overview, acquisition, content, funnel, engagement, enquiries, customers, insights, realtime] = await Promise.all([
    section(staff, `${base}/overview/?${q}`, overviewSchema),
    section(staff, `${base}/acquisition/?${q}`, acquisitionSchema),
    section(staff, `${base}/content/?${q}`, contentSchema),
    section(staff, `${base}/funnel/?${q}&form=booking`, funnelSchema),
    section(staff, `${base}/engagement/?${q}`, engagementSchema),
    section(staff, `${base}/enquiries/?${q}`, enquiriesSchema),
    section(staff, `${base}/customers/?${q}`, customersSchema),
    section(staff, `${base}/insights/?${q}`, insightsSchema),
    section(staff, `${base}/realtime/`, realtimeSchema),
  ]);
  return { overview, acquisition, content, funnel, engagement, enquiries, customers, insights, realtime };
}

export type AnalyticsData = Awaited<ReturnType<typeof loadAnalytics>>;
