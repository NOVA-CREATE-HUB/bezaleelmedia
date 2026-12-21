/*
 * Pure helpers for the Administrator screens: staff accounts and the
 * activity log. No server code, so the browser can use them and they can be
 * unit-tested. Values follow the backend (apps/common/staff.py and the
 * ActivityLog.Action choices in apps/common/models.py).
 */

export const STAFF_ROLES = ["editor", "publisher", "administrator"] as const;
export type StaffRoleValue = (typeof STAFF_ROLES)[number];

export const STAFF_ROLE_LABEL: Record<StaffRoleValue, string> = {
  editor: "Editor",
  publisher: "Publisher",
  administrator: "Administrator",
};

/** What each role can do, in a line, for the add form and the role picker. */
export const STAFF_ROLE_HINT: Record<StaffRoleValue, string> = {
  editor: "Writes and edits drafts, and answers enquiries.",
  publisher: "Also reviews and publishes, edits the homepage and menus, and sees customers.",
  administrator: "Everything, plus settings, budget bands, staff accounts and the activity log.",
};

export const USERS_PAGE_SIZE = 25;
export const ACTIVITY_PAGE_SIZE = 25;

export type UserFilters = { q: string; role: StaffRoleValue | ""; active: "true" | "false" | ""; page: number };

export type ActivityFilters = {
  q: string;
  actor: string;
  action: string;
  type: string;
  /** YYYY-MM-DD, both days included. */
  from: string;
  to: string;
  page: number;
};

export function isStaffRole(value: unknown): value is StaffRoleValue {
  return (STAFF_ROLES as readonly string[]).includes(String(value));
}

/**
 * The backend's two guards, in plainer words. Anything else is passed on as
 * the backend wrote it.
 */
export function guardMessage(text: string): string {
  if (/at least one active administrator/i.test(text)) {
    return "This is the only active Administrator left, so their access can't be removed. Make someone else an Administrator first.";
  }
  if (/your own administrator access/i.test(text)) {
    return "You can't remove your own Administrator access. Ask another Administrator to do it.";
  }
  return text;
}

/* ---------- Activity ---------- */

export const ACTIVITY_ACTIONS = [
  "created",
  "updated",
  "submitted",
  "published",
  "unpublished",
  "rejected",
  "deleted",
  "uploaded",
  "exported",
  "messaged",
  "quoted",
  "logged_in",
  "password_changed",
] as const;
export type ActivityAction = (typeof ACTIVITY_ACTIONS)[number];

/** For the filter menu. */
export const ACTION_LABEL: Record<ActivityAction, string> = {
  created: "Created",
  updated: "Updated",
  submitted: "Submitted for review",
  published: "Published",
  unpublished: "Unpublished",
  rejected: "Sent back to draft",
  deleted: "Deleted",
  uploaded: "Uploaded",
  exported: "Exported",
  messaged: "Sent a message",
  quoted: "Sent a quote",
  logged_in: "Signed in",
  password_changed: "Changed password",
};

/** The verb in "Efua Owusu published Wedding at Aburi". */
const ACTION_VERB: Record<ActivityAction, string> = {
  created: "created",
  updated: "updated",
  submitted: "submitted for review",
  published: "published",
  unpublished: "unpublished",
  rejected: "sent back to draft",
  deleted: "deleted",
  uploaded: "uploaded",
  exported: "exported",
  messaged: "sent a message on",
  quoted: "sent a quote on",
  logged_in: "signed in",
  password_changed: "changed their password",
};

export function actionVerb(action: string, fallback = ""): string {
  return ACTION_VERB[action as ActivityAction] ?? (fallback.toLowerCase() || action.replace(/_/g, " "));
}

/** Actions about the person themselves: the sentence needs no item. */
export function isSelfAction(action: string): boolean {
  return action === "logged_in" || action === "password_changed";
}

/** The backend's content type (ContentType.model) for each kind of item, with a name for people. */
export const ACTIVITY_TYPES = [
  ["project", "Project"],
  ["service", "Service"],
  ["page", "Page"],
  ["testimonial", "Testimonial"],
  ["client", "Client"],
  ["post", "Journal post"],
  ["enquiry", "Enquiry"],
  ["mediaasset", "Media file"],
  ["video", "Video"],
  ["budgetrangeset", "Budget bands"],
  ["sitesettings", "Settings"],
  ["homepage", "Homepage"],
  ["menu", "Menu"],
  ["user", "Account"],
] as const;
export type ActivityType = (typeof ACTIVITY_TYPES)[number][0];

const TYPE_LABEL: Record<string, string> = Object.fromEntries(ACTIVITY_TYPES);

export function typeLabel(type: string): string {
  return TYPE_LABEL[type] ?? "";
}

export function isActivityType(value: unknown): value is ActivityType {
  return String(value) in TYPE_LABEL;
}

const CONTENT_ROUTE: Record<string, string> = {
  project: "projects",
  service: "services",
  page: "pages",
  testimonial: "testimonials",
  client: "clients",
  post: "posts",
};

/**
 * Where an item opens in the dashboard, or null when there is no screen for
 * it (deleted items, or a type the dashboard doesn't edit).
 */
export function itemLink(type: string, id: string, label = ""): string | null {
  const safeId = /^\d+$/.test(id) ? id : "";
  if (CONTENT_ROUTE[type]) return safeId ? `/dashboard/content/${CONTENT_ROUTE[type]}/${safeId}` : null;
  switch (type) {
    case "enquiry":
      return safeId ? `/dashboard/enquiries/${safeId}` : null;
    case "mediaasset":
      return safeId ? `/dashboard/media/${safeId}` : null;
    case "video":
      return safeId ? `/dashboard/videos/${safeId}` : null;
    case "budgetrangeset":
      return "/dashboard/budget-bands";
    case "sitesettings":
      return "/dashboard/settings";
    case "homepage":
      return "/dashboard/home";
    case "menu":
      return "/dashboard/menus";
    case "user":
      return label ? `/dashboard/users?q=${encodeURIComponent(label)}` : "/dashboard/users";
    default:
      return null;
  }
}

/** A YYYY-MM-DD from a date field, or "" when it isn't one. */
export function cleanDate(value: string | null): string {
  const text = String(value ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return "";
  const date = new Date(`${text}T00:00:00Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== text ? "" : text;
}

/**
 * The backend's since/until (since inclusive, until exclusive) for a From and
 * To day. Accra keeps GMT all year, so the studio's days are UTC days.
 */
export function dayRange(from: string, to: string): { since?: string; until?: string } {
  const range: { since?: string; until?: string } = {};
  if (from) range.since = `${from}T00:00:00Z`;
  if (to) {
    const next = new Date(`${to}T00:00:00Z`);
    next.setUTCDate(next.getUTCDate() + 1);
    range.until = next.toISOString().replace(".000Z", "Z");
  }
  return range;
}
