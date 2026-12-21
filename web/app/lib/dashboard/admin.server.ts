import { z } from "zod";

import { staffGet } from "~/lib/api/staff.server";
import type { Staff } from "~/lib/auth/session.server";

import {
  ACTIVITY_ACTIONS,
  ACTIVITY_PAGE_SIZE,
  cleanDate,
  dayRange,
  isActivityType,
  isStaffRole,
  USERS_PAGE_SIZE,
  type ActivityFilters,
  type UserFilters,
} from "./admin";

/*
 * The Administrator screens' calls to the staff API: staff accounts
 * (GET/POST/PATCH dashboard/users/, POST users/{id}/send-password-link/)
 * and the activity log (GET dashboard/activity/). Shapes follow
 * apps/common/staff.py: StaffUserSerializer and ActivitySerializer.
 */

const page = <T extends z.ZodType>(row: T) =>
  z.object({
    count: z.number(),
    next: z.string().nullable().default(null),
    previous: z.string().nullable().default(null),
    results: z.array(row),
  });

export const staffUserSchema = z.object({
  id: z.number(),
  name: z.string().default(""),
  email: z.string(),
  role: z.string().nullable().default(null),
  is_active: z.boolean().default(true),
  last_login: z.string().nullable().default(null),
  date_joined: z.string().default(""),
});
export type StaffUser = z.infer<typeof staffUserSchema>;
export const staffUserPageSchema = page(staffUserSchema);

export const activitySchema = z.object({
  id: z.number(),
  actor: z.number().nullable().default(null),
  actor_name: z.string().default(""),
  action: z.string(),
  action_label: z.string().default(""),
  object_type: z.string().default(""),
  object_id: z.string().default(""),
  object_label: z.string().default(""),
  note: z.string().default(""),
  created_at: z.string(),
});
export type Activity = z.infer<typeof activitySchema>;
export const activityPageSchema = page(activitySchema);


/* ---------- Staff ---------- */

export function readUserFilters(url: URL): UserFilters {
  const role = url.searchParams.get("role") ?? "";
  const active = url.searchParams.get("active") ?? "";
  return {
    q: (url.searchParams.get("q") ?? "").trim().slice(0, 100),
    role: isStaffRole(role) ? role : "",
    active: active === "true" || active === "false" ? active : "",
    page: Math.max(1, Number(url.searchParams.get("page")) || 1),
  };
}

export function listUsers(staff: Staff, f: UserFilters) {
  const query = new URLSearchParams({ page: String(f.page), page_size: String(USERS_PAGE_SIZE) });
  if (f.q) query.set("search", f.q);
  if (f.role) query.set("role", f.role);
  if (f.active) query.set("is_active", f.active);
  return staffGet(staff, `/dashboard/users/?${query}`, staffUserPageSchema);
}

/** Everyone on the staff, for the activity log's "Who" menu. Null when it can't load. */
export async function allStaff(staff: Staff): Promise<{ id: number; label: string }[] | null> {
  try {
    const reply = await staffGet(staff, "/dashboard/users/?page_size=200", staffUserPageSchema);
    return reply.results.map((u) => ({ id: u.id, label: u.name || u.email }));
  } catch (error) {
    console.error("[activity] staff list failed:", error);
    return null;
  }
}

/* ---------- Activity ---------- */

export function readActivityFilters(url: URL): ActivityFilters {
  const p = url.searchParams;
  const actor = p.get("actor") ?? "";
  const action = p.get("action") ?? "";
  const type = p.get("type") ?? "";
  let from = cleanDate(p.get("from"));
  let to = cleanDate(p.get("to"));
  if (from && to && from > to) [from, to] = [to, from];
  return {
    q: (p.get("q") ?? "").trim().slice(0, 100),
    actor: /^\d+$/.test(actor) ? actor : "",
    action: (ACTIVITY_ACTIONS as readonly string[]).includes(action) ? action : "",
    type: isActivityType(type) ? type : "",
    from,
    to,
    page: Math.max(1, Number(p.get("page")) || 1),
  };
}

export function listActivity(staff: Staff, f: ActivityFilters) {
  const query = new URLSearchParams({ page: String(f.page), page_size: String(ACTIVITY_PAGE_SIZE) });
  if (f.q) query.set("search", f.q);
  if (f.actor) query.set("actor", f.actor);
  if (f.action) query.set("action", f.action);
  if (f.type) query.set("type", f.type);
  const { since, until } = dayRange(f.from, f.to);
  if (since) query.set("since", since);
  if (until) query.set("until", until);
  return staffGet(staff, `/dashboard/activity/?${query}`, activityPageSchema);
}
