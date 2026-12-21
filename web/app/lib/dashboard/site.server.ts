import { redirect } from "react-router";
import { z } from "zod";

import { staffGet, staffSend } from "~/lib/api/staff.server";
import { homeFor } from "~/lib/auth/roles";
import type { Me, Staff } from "~/lib/auth/session.server";

import { apiErrors, type FormErrors } from "./site";

/*
 * The site screens' calls to the staff API (dashboard-api.md §6, plus budget
 * bands and customers): settings, the homepage, menus, budget-band versions
 * and the customer list. Shapes follow the backend's serializers
 * (apps/common/site_views.py, apps/enquiries/dashboard.py,
 * apps/customers/dashboard.py).
 */

/** Sends a page that a role can't use back to that role's own overview. */
export function allowOnly(staff: Staff, can: (p: Me["permissions"]) => boolean) {
  if (!can(staff.me.permissions)) throw redirect(homeFor(staff.me.role), { headers: staff.headers });
}

export type SendResult<T> = { ok: true; body: T } | { ok: false; errors: FormErrors };

const UNREACHABLE = "We couldn't reach the studio server. Your changes weren't saved.";

/** One write to the staff API, with its errors already in plain words. */
export async function save<S extends z.ZodType>(
  staff: Staff,
  method: "POST" | "PUT" | "PATCH" | "DELETE",
  path: string,
  body: unknown,
  schema: S,
  ok: number[] = [200, 201, 204],
): Promise<SendResult<z.infer<S>>> {
  let reply: { status: number; body: unknown };
  try {
    reply = await staffSend(staff, method, path, body);
  } catch (error) {
    console.error(`[site] ${method} ${path} unreachable:`, error);
    return { ok: false, errors: { form: UNREACHABLE } };
  }
  if (ok.includes(reply.status)) {
    const parsed = schema.safeParse(reply.body);
    if (parsed.success) return { ok: true, body: parsed.data };
    console.error(`[site] ${method} ${path}: unexpected reply`, parsed.error.issues);
    return { ok: false, errors: { form: "Saved, but the reply looked wrong. Refresh the page to check." } };
  }
  return { ok: false, errors: apiErrors(reply.status, reply.body) };
}

/* ---------- Choices: images, videos and pages to link to ---------- */

const choiceRow = z.object({ id: z.number(), title: z.string().default(""), alt_text: z.string().optional() });
const pageOf = <T extends z.ZodType>(row: T) =>
  z.union([z.object({ results: z.array(row) }).transform((p) => p.results), z.array(row)]);

export type Choice = { id: number; label: string };

async function choices(staff: Staff, path: string, what: string): Promise<Choice[] | null> {
  try {
    const rows = await staffGet(staff, path, pageOf(choiceRow));
    return rows.map((r) => ({ id: r.id, label: r.title || r.alt_text || `${what} ${r.id}` }));
  } catch (error) {
    console.error(`[site] ${what} choices failed:`, error);
    return null;
  }
}

export const imageChoices = (staff: Staff) => choices(staff, "/dashboard/media/?kind=image&page_size=200", "Image");
export const videoChoices = (staff: Staff) => choices(staff, "/dashboard/videos/?page_size=200", "Video");
export const pageChoices = (staff: Staff) => choices(staff, "/dashboard/pages/?page_size=200&ordering=title", "Page");

/* ---------- Settings ---------- */

const text = z.string().nullable().default("").transform((v) => v ?? "");
const id = z.number().nullable().default(null);

export const settingsSchema = z.object({
  site_name: text,
  tagline: text,
  booking_intro: text,
  contact_email: text,
  contact_phone: text,
  whatsapp_number: text,
  address: text,
  map_url: text,
  enquiry_notification_emails: text,
  instagram_url: text,
  youtube_url: text,
  facebook_url: text,
  x_url: text,
  tiktok_url: text,
  linkedin_url: text,
  vimeo_url: text,
  default_seo_title: text,
  default_seo_description: text,
  logo: id,
  logo_dark: id,
  favicon: id,
  default_share_image: id,
  updated_at: z.string().default(""),
});
export type Settings = z.infer<typeof settingsSchema>;

export const SETTINGS_TEXT = [
  "site_name",
  "tagline",
  "booking_intro",
  "contact_email",
  "contact_phone",
  "whatsapp_number",
  "address",
  "map_url",
  "enquiry_notification_emails",
  "instagram_url",
  "youtube_url",
  "facebook_url",
  "x_url",
  "tiktok_url",
  "linkedin_url",
  "vimeo_url",
  "default_seo_title",
  "default_seo_description",
] as const;
export const SETTINGS_IMAGES = ["logo", "logo_dark", "favicon", "default_share_image"] as const;

export const getSettings = (staff: Staff) => staffGet(staff, "/dashboard/settings/", settingsSchema);

/* ---------- Homepage ---------- */

export const homeSchema = z.object({
  hero_heading: text,
  hero_subheading: text,
  hero_video: id,
  hero_poster: id,
  hero_cta_label: text,
  hero_cta_url: text,
  hero_secondary_cta_label: text,
  hero_secondary_cta_url: text,
  services_heading: text,
  services_intro: text,
  work_heading: text,
  work_intro: text,
  clients_heading: text,
  testimonials_heading: text,
  journal_heading: text,
  booking_cta_heading: text,
  booking_cta_text: text,
  seo: z
    .object({ title: text, description: text, share_image: id })
    .prefault({}),
  updated_at: z.string().default(""),
  updated_by_name: text,
});
export type Home = z.infer<typeof homeSchema>;

export const HOME_TEXT = [
  "hero_heading",
  "hero_subheading",
  "hero_cta_label",
  "hero_cta_url",
  "hero_secondary_cta_label",
  "hero_secondary_cta_url",
  "services_heading",
  "services_intro",
  "work_heading",
  "work_intro",
  "clients_heading",
  "testimonials_heading",
  "journal_heading",
  "booking_cta_heading",
  "booking_cta_text",
] as const;

export const getHome = (staff: Staff) => staffGet(staff, "/dashboard/home/", homeSchema);

export const previewLinkSchema = z.object({ url: z.string(), expires_at: z.string().default("") });

/* ---------- Menus ---------- */

type MenuItemOut = {
  id: number;
  label: string;
  page: number | null;
  url: string;
  href: string;
  open_in_new_tab: boolean;
  children: MenuItemOut[];
};
const menuItemSchema: z.ZodType<MenuItemOut> = z.lazy(() =>
  z.object({
    id: z.number(),
    label: z.string(),
    page: z.number().nullable().default(null),
    url: z.string().default(""),
    href: z.string().default(""),
    open_in_new_tab: z.boolean().default(false),
    children: z.array(menuItemSchema).default([]),
  }),
);
export const menuSchema = z.object({ location: z.string(), name: z.string(), items: z.array(menuItemSchema) });
export type Menu = z.infer<typeof menuSchema>;

export const getMenus = (staff: Staff) => staffGet(staff, "/dashboard/menus/", z.array(menuSchema));

/* ---------- Budget bands ---------- */

const amount = z.union([z.string(), z.number()]).nullable().default(null).transform((v) => (v === null ? null : String(v)));

export const bandSchema = z.object({
  id: z.number(),
  label: text,
  min_amount: amount,
  max_amount: amount,
  order: z.number().default(0),
  is_active: z.boolean().default(true),
});
export const bandSetSchema = z.object({
  id: z.number(),
  name: z.string(),
  currency: z.string().default("GHS"),
  effective_from: z.string().nullable().default(null),
  notes: text,
  is_active: z.boolean().default(false),
  ranges: z.array(bandSchema).default([]),
  enquiry_count: z.number().default(0),
  updated_at: z.string().default(""),
});
export type BandSet = z.infer<typeof bandSetSchema>;

export const getBandSets = (staff: Staff) =>
  staffGet(staff, "/dashboard/budget-bands/", pageOf(bandSetSchema));

/* ---------- Customers ---------- */

export const customerSchema = z.object({
  id: z.number(),
  name: text,
  email: z.string(),
  phone: text,
  organisation: text,
  email_verified: z.boolean().default(false),
  is_active: z.boolean().default(true),
  bookings: z.number().default(0),
  last_booking_at: z.string().nullable().default(null),
  date_joined: z.string(),
});
export type Customer = z.infer<typeof customerSchema>;

export const customerPageSchema = z.object({
  count: z.number(),
  next: z.string().nullable().default(null),
  previous: z.string().nullable().default(null),
  results: z.array(customerSchema),
});

/** Bookings made from an account: enough to list them under their customer. */
export const accountBookingSchema = z.object({
  id: z.number(),
  reference: z.string(),
  status: z.string(),
  service_title: z.string().default(""),
  kind_label: z.string().default(""),
  customer: z.number().nullable().default(null),
  created_at: z.string(),
});
export const accountBookingsSchema = z.object({ results: z.array(accountBookingSchema) });
export type AccountBooking = z.infer<typeof accountBookingSchema>;
