import { useEffect, useRef, useState } from "react";
import { data, Form, Link, redirect, useNavigation } from "react-router";
import { z } from "zod";

import type { Route } from "./+types/users";
import { DashboardError } from "~/components/dashboard/DashboardError";
import { Card, FormStatus, TextField } from "~/components/dashboard/site/fields";
import { ApiError } from "~/lib/api/client.server";
import { requireStaff } from "~/lib/auth/session.server";
import {
  guardMessage,
  isStaffRole,
  STAFF_ROLE_HINT,
  STAFF_ROLE_LABEL,
  STAFF_ROLES,
  USERS_PAGE_SIZE,
  type StaffRoleValue,
  type UserFilters,
} from "~/lib/dashboard/admin";
import { listUsers, readUserFilters, staffUserSchema } from "~/lib/dashboard/admin.server";
import { when, whenAt } from "~/lib/dashboard/format";
import type { FormErrors } from "~/lib/dashboard/site";
import { allowOnly, save } from "~/lib/dashboard/site.server";
import { useLiveSearch } from "~/lib/dashboard/useLiveSearch";

/*
 * /dashboard/users: the staff accounts (GET/POST/PATCH dashboard/users/,
 * Administrators only: can_manage_users). New staff get an email with a
 * link to choose their password (the backend sends it on create). Accounts
 * are deactivated, never deleted, so their history stays. The backend
 * refuses to remove your own access or the last active Administrator's;
 * this page keeps your own row read-only and puts those refusals in plain
 * words.
 */

export async function loader({ request }: Route.LoaderArgs) {
  const staff = await requireStaff(request);
  allowOnly(staff, (p) => p.can_manage_users);
  const filters = readUserFilters(new URL(request.url));
  let reply;
  try {
    reply = await listUsers(staff, filters);
  } catch (error) {
    // A page past the end (after a filter, say): back to the first page.
    if (error instanceof ApiError && error.status === 404 && filters.page > 1) {
      const url = new URL(request.url);
      url.searchParams.delete("page");
      throw redirect(`${url.pathname}${url.search}`, { headers: staff.headers });
    }
    throw error;
  }
  const now = new Date();
  return data(
    {
      filters,
      count: reply.count,
      hasNext: Boolean(reply.next),
      hasPrevious: Boolean(reply.previous),
      users: reply.results.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        role: isStaffRole(u.role) ? u.role : null,
        isActive: u.is_active,
        isMe: u.id === staff.me.id,
        lastSeen: u.last_login ? whenAt(u.last_login, now) : "",
        added: u.date_joined ? when(u.date_joined, now) : "",
      })),
    },
    { headers: staff.headers },
  );
}

type Intent = "create" | "role" | "deactivate" | "reactivate" | "password";
export type UserReply = { intent: Intent; id: number | null; ok: boolean; errors?: FormErrors; message?: string; at: number };

const INTENTS: readonly Intent[] = ["create", "role", "deactivate", "reactivate", "password"];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Field errors kept, the form sentence put in plain words. */
function plain(errors: FormErrors): FormErrors {
  return errors.form ? { ...errors, form: guardMessage(errors.form) } : errors;
}

export async function action({ request }: Route.ActionArgs) {
  const staff = await requireStaff(request);
  allowOnly(staff, (p) => p.can_manage_users);
  const form = await request.formData();
  const intent = String(form.get("intent") ?? "") as Intent;
  const id = Number(form.get("id")) || null;
  const at = Date.now();
  const reply = (r: Omit<UserReply, "at" | "intent" | "id">) => data<UserReply>({ ...r, intent, id, at }, { headers: staff.headers });

  if (!INTENTS.includes(intent) || (intent !== "create" && !id)) {
    return reply({ ok: false, errors: { form: "That action isn't available. Refresh the page and try again." } });
  }
  const name = String(form.get("name") ?? "").trim();

  if (intent === "create") {
    const email = String(form.get("email") ?? "").trim().toLowerCase();
    const role = String(form.get("role") ?? "");
    const errors: FormErrors = {};
    if (!name) errors.name = "Enter their full name.";
    else if (name.length > 150) errors.name = "Keep the name to 150 characters.";
    if (!email) errors.email = "Enter their email address.";
    else if (!EMAIL.test(email)) errors.email = "Enter an email address like name@example.com.";
    if (!isStaffRole(role)) errors.role = "Choose a role.";
    if (Object.keys(errors).length) return reply({ ok: false, errors });
    const result = await save(staff, "POST", "/dashboard/users/", { name, email, role, is_active: true }, staffUserSchema);
    if (!result.ok) return reply({ ok: false, errors: plain(result.errors) });
    const who = result.body.name.split(/\s+/)[0] || result.body.email;
    return reply({ ok: true, message: `${who} is added as ${STAFF_ROLE_LABEL[role as StaffRoleValue]}. We emailed ${result.body.email} a link to choose a password.` });
  }

  // Your own access is changed by another Administrator, never here.
  if (id === staff.me.id && intent !== "password") {
    return reply({ ok: false, errors: { form: guardMessage("You can't remove your own administrator access.") } });
  }

  if (intent === "password") {
    const result = await save(staff, "POST", `/dashboard/users/${id}/send-password-link/`, undefined, z.unknown());
    return result.ok
      ? reply({ ok: true, message: "Password link sent. It works once and runs out after a few days." })
      : reply({ ok: false, errors: plain(result.errors) });
  }

  const body =
    intent === "role"
      ? { role: String(form.get("role") ?? "") }
      : { is_active: intent === "reactivate" };
  if (intent === "role" && !isStaffRole(body.role)) return reply({ ok: false, errors: { form: "Choose a role." } });
  const result = await save(staff, "PATCH", `/dashboard/users/${id}/`, body, staffUserSchema);
  if (!result.ok) return reply({ ok: false, errors: plain(result.errors) });
  const who = name || result.body.name || result.body.email;
  const message =
    intent === "role"
      ? `${who} is now ${STAFF_ROLE_LABEL[result.body.role as StaffRoleValue] ?? "changed"}.`
      : intent === "deactivate"
        ? `${who} is deactivated and can't sign in. Reactivate the account to let them back.`
        : `${who} can sign in again.`;
  return reply({ ok: true, message });
}

export function meta() {
  return [{ title: "Staff | Bezaleel Studio" }, { name: "robots", content: "noindex" }];
}

function pageLink(f: UserFilters, page: number): string {
  const params = new URLSearchParams();
  if (f.q) params.set("q", f.q);
  if (f.role) params.set("role", f.role);
  if (f.active) params.set("active", f.active);
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return `/dashboard/users${query ? `?${query}` : ""}`;
}

type Row = Route.ComponentProps["loaderData"]["users"][number];

function initials(name: string, email: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length) return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
  return email.slice(0, 1).toUpperCase();
}

export default function UsersPage({ loaderData, actionData }: Route.ComponentProps) {
  const { filters, count, hasNext, hasPrevious, users } = loaderData;
  const liveSearch = useLiveSearch(filters.q);
  const navigation = useNavigation();
  const sending = navigation.state === "submitting" ? navigation.formData : undefined;
  const busy = sending ? `${String(sending.get("intent") ?? "")}-${String(sending.get("id") ?? "")}` : null;
  const loading = navigation.state === "loading" && navigation.location.pathname === "/dashboard/users";

  const created = actionData?.intent === "create" ? actionData : undefined;
  // The add form opens from the header button, and closes once someone is added.
  const [openedAt, setOpenedAt] = useState<number | null>(null);
  const addOpen = openedAt !== null && !(created?.ok && created.at > openedAt);
  const addPanel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (openedAt !== null) addPanel.current?.querySelector<HTMLInputElement>("input")?.focus();
  }, [openedAt]);

  const filtered = Boolean(filters.q || filters.role || filters.active);
  const first = (filters.page - 1) * USERS_PAGE_SIZE + 1;
  const last = first + users.length - 1;
  const rowReply = actionData && actionData.intent !== "create" ? actionData : undefined;

  return (
    <div className="grid gap-[clamp(16px,2vw,24px)]">
      <header className="dash-head">
        <div>
          <p className="site-kicker">Site</p>
          <h1 className="dash-title">Staff</h1>
          <p className="dash-head-sub">
            Who can sign in to the dashboard and what their role lets them do. Deactivate an account instead of deleting it, so its history stays.
          </p>
        </div>
        <div className="dash-actions">
          <button
            type="button"
            className="btn btn-primary"
            aria-expanded={addOpen}
            aria-controls="add-staff"
            onClick={() => setOpenedAt(addOpen ? null : Date.now())}
          >
            Add a staff member
          </button>
        </div>
      </header>

      {created?.ok && !addOpen ? (
        <FormStatus done errors={undefined} stamp={created.at} doneText={created.message} />
      ) : null}

      <div ref={addPanel} id="add-staff" hidden={!addOpen}>
        {addOpen ? (
          <Card
            id="add-staff-title"
            title="Add a staff member"
            intro="They get an email with a link to choose their own password. You can change their role at any time."
          >
            <FormStatus done={false} errors={created?.ok ? undefined : created?.errors} stamp={created?.ok ? undefined : created?.at} />
            <Form method="post" className="grid gap-4">
              <div className="site-pair">
                <TextField name="name" idPrefix="new-" label="Full name" defaultValue="" maxLength={150} autoComplete="off" required error={created?.errors?.name} />
                <TextField name="email" idPrefix="new-" label="Email address" type="email" defaultValue="" autoComplete="off" required error={created?.errors?.email} />
              </div>
              <fieldset className="grid gap-2" aria-describedby={created?.errors?.role ? "new-role-error" : "new-role-hint"}>
                <legend className="mb-2 font-medium">Role</legend>
                <div className="media-chips">
                  {STAFF_ROLES.map((r) => (
                    <label key={r} className="pick media-chip">
                      <input type="radio" name="role" value={r} defaultChecked={r === "editor"} className="sr-only" required />
                      <span>{STAFF_ROLE_LABEL[r]}</span>
                    </label>
                  ))}
                </div>
                <ul id="new-role-hint" className="staff-role-hints">
                  {STAFF_ROLES.map((r) => (
                    <li key={r}>
                      <span className="font-medium text-fg">{STAFF_ROLE_LABEL[r]}:</span> {STAFF_ROLE_HINT[r]}
                    </li>
                  ))}
                </ul>
                {created?.errors?.role ? (
                  <p id="new-role-error" className="field-error">
                    {created.errors.role}
                  </p>
                ) : null}
              </fieldset>
              <div className="flex flex-wrap gap-2">
                <button type="submit" name="intent" value="create" className="btn btn-primary" disabled={busy !== null}>
                  {busy === "create-" ? "Adding…" : "Add and send the email"}
                </button>
                <button type="button" className="btn btn-ghost" onClick={() => setOpenedAt(null)}>
                  Cancel
                </button>
              </div>
            </Form>
          </Card>
        ) : null}
      </div>

      {/* Keyed by the chips and menu, so Clear and the back button reset them; the search box follows the URL itself. */}
      <Form key={`${filters.role}|${filters.active}`} method="get" className="media-filters" role="search" aria-label="Filter staff">
        <div className="field media-filter-search">
          <label htmlFor="q" className="sr-only">
            Search
          </label>
          <input id="q" name="q" type="search" defaultValue={filters.q} {...liveSearch} placeholder="Search names or emails" className="input" />
        </div>
        <fieldset className="media-chips">
          <legend className="sr-only">Role</legend>
          {([["", "All roles"], ...STAFF_ROLES.map((r) => [r, `${STAFF_ROLE_LABEL[r]}s`])] as const).map(([value, label]) => (
            <label key={value || "all"} className="pick media-chip">
              <input type="radio" name="role" value={value} defaultChecked={filters.role === value} className="sr-only" />
              <span>{label}</span>
            </label>
          ))}
        </fieldset>
        <div className="field media-filter-collection">
          <label htmlFor="active" className="sr-only">
            Account
          </label>
          <select id="active" name="active" defaultValue={filters.active} className="input">
            <option value="">All accounts</option>
            <option value="true">Active</option>
            <option value="false">Deactivated</option>
          </select>
        </div>
        <div className="flex items-center gap-2">
          <button type="submit" className="btn btn-secondary media-filter-btn">
            Show
          </button>
          {filtered ? (
            <Link to="/dashboard/users" className="btn btn-secondary media-filter-btn">
              Clear
            </Link>
          ) : null}
        </div>
      </Form>

      <section className="panel" aria-labelledby="staff-count" aria-busy={loading || undefined}>
        <div className="flex flex-wrap items-baseline justify-between gap-3 pb-2">
          <h2 id="staff-count" className="dash-h2">
            {count === 1 ? "1 staff account" : `${count} staff accounts`}
          </h2>
          {users.length && (hasNext || hasPrevious) ? (
            <p className="text-sm text-fg-2">
              Showing {first} to {last}
            </p>
          ) : null}
        </div>

        {users.length ? (
          <ul className="staff-list">
            {users.map((u) => (
              <StaffRow key={u.id} user={u} reply={rowReply?.id === u.id ? rowReply : undefined} busy={busy} />
            ))}
          </ul>
        ) : (
          <p className="dash-empty">{filtered ? "No staff accounts match these filters." : "No staff accounts yet."}</p>
        )}

        {hasPrevious || hasNext ? (
          <nav className="flex justify-between gap-3 pt-4" aria-label="Pages of staff">
            {hasPrevious ? (
              <Link to={pageLink(filters, filters.page - 1)} className="btn btn-ghost">
                Previous page
              </Link>
            ) : (
              <span />
            )}
            {hasNext ? (
              <Link to={pageLink(filters, filters.page + 1)} className="btn btn-ghost">
                Next page
              </Link>
            ) : null}
          </nav>
        ) : null}
      </section>
    </div>
  );
}

function StaffRow({ user: u, reply, busy }: { user: Row; reply?: UserReply; busy: string | null }) {
  const [confirming, setConfirming] = useState(false);
  const [role, setRole] = useState<string>(u.role ?? "");
  const label = u.name || u.email;
  const p = `staff-${u.id}`;
  const message = useRef<HTMLParagraphElement>(null);
  const failed = useRef<HTMLDivElement>(null);

  // After a reply, the row's message takes focus so screen readers hear it.
  useEffect(() => {
    if (!reply) return;
    (reply.ok ? message : failed).current?.focus();
  }, [reply]);
  // A saved change ends the confirm step; the menu follows what was saved.
  const [seen, setSeen] = useState({ reply, role: u.role });
  if (seen.reply !== reply || seen.role !== u.role) {
    setSeen({ reply, role: u.role });
    if (reply?.ok) setConfirming(false);
    setRole(u.role ?? "");
  }

  const working = (intent: string) => busy === `${intent}-${u.id}`;
  const action = u.isActive ? "deactivate" : "reactivate";

  return (
    <li className="staff-row" aria-labelledby={`${p}-name`} data-inactive={!u.isActive || undefined}>
      <div className="staff-who">
        <span className="staff-avatar" aria-hidden="true">
          {initials(u.name, u.email)}
        </span>
        <div className="min-w-0">
          <p id={`${p}-name`} className="font-medium break-words">
            {label}
            {u.isMe ? <span className="ref">You</span> : null}
          </p>
          <p className="text-sm text-fg-2 break-all">
            <a className="underline underline-offset-4" href={`mailto:${u.email}`}>
              {u.email}
            </a>
          </p>
          <p className="text-sm text-fg-2">{u.lastSeen ? `Last signed in ${u.lastSeen}` : "Hasn't signed in yet"}</p>
          {u.added ? <p className="text-sm text-fg-2">Added {u.added}</p> : null}
        </div>
      </div>

      <div className="staff-state">
        <span className="status-chip staff-chip" data-status={u.isActive ? "active" : "inactive"}>
          {u.isActive ? "Active" : "Deactivated"}
        </span>
      </div>

      {u.isMe ? (
        <div className="staff-controls">
          <span className="role-chip" data-role={u.role ?? "administrator"}>
            {u.role ? STAFF_ROLE_LABEL[u.role] : "No role"}
          </span>
          <p className="text-sm text-fg-2">Your own access is changed by another Administrator.</p>
        </div>
      ) : confirming ? (
        <Form method="post" className="staff-confirm" aria-label={`Confirm for ${label}`}>
          <input type="hidden" name="id" value={u.id} />
          <input type="hidden" name="name" value={label} />
          <p className="text-sm">
            {u.isActive
              ? `Deactivate ${label}? They're signed out and can't sign in until you reactivate the account. Their work and history stay.`
              : `Reactivate ${label}? They can sign in again with their old password, as ${u.role ? STAFF_ROLE_LABEL[u.role] : "staff"}.`}
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              name="intent"
              value={action}
              className={`btn site-btn-sm ${u.isActive ? "btn-ghost site-danger" : "btn-primary"}`}
              disabled={busy !== null}
            >
              {working(action) ? "Saving…" : u.isActive ? "Yes, deactivate" : "Yes, reactivate"}
            </button>
            <button type="button" className="btn btn-ghost site-btn-sm" onClick={() => setConfirming(false)}>
              {u.isActive ? "Keep active" : "Cancel"}
            </button>
          </div>
        </Form>
      ) : (
        <div className="staff-controls">
          <Form method="post" className="staff-role-form">
            <input type="hidden" name="id" value={u.id} />
            <input type="hidden" name="name" value={label} />
            <label htmlFor={`${p}-role`} className="sr-only">
              Role for {label}
            </label>
            <select id={`${p}-role`} name="role" className="input staff-select" value={role} onChange={(e) => setRole(e.currentTarget.value)}>
              {u.role ? null : <option value="">No role</option>}
              {STAFF_ROLES.map((r) => (
                <option key={r} value={r}>
                  {STAFF_ROLE_LABEL[r]}
                </option>
              ))}
            </select>
            <button
              type="submit"
              name="intent"
              value="role"
              className="btn btn-ghost site-btn-sm"
              disabled={busy !== null || role === (u.role ?? "") || !role}
            >
              {working("role") ? "Saving…" : "Change role"}
              <span className="sr-only"> for {label}</span>
            </button>
          </Form>
          <div className="flex flex-wrap gap-2">
            {u.isActive ? (
              <Form method="post">
                <input type="hidden" name="id" value={u.id} />
                <button type="submit" name="intent" value="password" className="btn btn-ghost site-btn-sm" disabled={busy !== null}>
                  {working("password") ? "Sending…" : "Send password link"}
                  <span className="sr-only"> to {label}</span>
                </button>
              </Form>
            ) : null}
            <button
              type="button"
              className={`btn btn-ghost site-btn-sm ${u.isActive ? "site-danger" : ""}`}
              onClick={() => setConfirming(true)}
            >
              {u.isActive ? "Deactivate" : "Reactivate"}
              <span className="sr-only"> {label}</span>
            </button>
          </div>
        </div>
      )}

      {reply?.ok ? (
        <p ref={message} tabIndex={-1} role="status" className="staff-msg dash-success">
          {reply.message}
        </p>
      ) : reply?.errors ? (
        <div ref={failed} tabIndex={-1} role="alert" className="staff-msg auth-error">
          {reply.errors.form ?? Object.values(reply.errors).find(Boolean) ?? "That change wasn't saved. Please try again."}
        </div>
      ) : null}
    </li>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return <DashboardError error={error} />;
}
