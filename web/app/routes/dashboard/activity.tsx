import { data, Form, Link, redirect, useNavigation } from "react-router";

import type { Route } from "./+types/activity";
import { DashboardError } from "~/components/dashboard/DashboardError";
import { ApiError } from "~/lib/api/client.server";
import { requireStaff } from "~/lib/auth/session.server";
import {
  ACTION_LABEL,
  ACTIVITY_ACTIONS,
  ACTIVITY_PAGE_SIZE,
  ACTIVITY_TYPES,
  actionVerb,
  isSelfAction,
  itemLink,
  typeLabel,
  type ActivityFilters,
} from "~/lib/dashboard/admin";
import { allStaff, listActivity, readActivityFilters } from "~/lib/dashboard/admin.server";
import { whenAt } from "~/lib/dashboard/format";
import { allowOnly } from "~/lib/dashboard/site.server";
import { useLiveSearch } from "~/lib/dashboard/useLiveSearch";

/*
 * /dashboard/activity: who did what to which item, and when, newest first
 * (GET dashboard/activity/, Administrators only: can_view_activity).
 * Filters are the backend's own: actor, action, type (the item's content
 * type), since and until; search looks in the item's name and the note.
 * Items open in the dashboard where it has a screen for them.
 */

export async function loader({ request }: Route.LoaderArgs) {
  const staff = await requireStaff(request);
  allowOnly(staff, (p) => p.can_view_activity);
  const filters = readActivityFilters(new URL(request.url));
  let reply;
  try {
    reply = await listActivity(staff, filters);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404 && filters.page > 1) {
      const url = new URL(request.url);
      url.searchParams.delete("page");
      throw redirect(`${url.pathname}${url.search}`, { headers: staff.headers });
    }
    throw error;
  }
  // The "Who" menu needs the staff list, which only user managers can read.
  const people = staff.me.permissions.can_manage_users ? await allStaff(staff) : null;
  const now = new Date();
  return data(
    {
      filters,
      people,
      count: reply.count,
      hasNext: Boolean(reply.next),
      hasPrevious: Boolean(reply.previous),
      rows: reply.results.map((a) => {
        const self = isSelfAction(a.action);
        return {
          id: a.id,
          actor: a.actor_name || "System",
          verb: actionVerb(a.action, a.action_label),
          action: a.action,
          item: self ? "" : a.object_label,
          type: self ? "" : typeLabel(a.object_type),
          href: self ? null : itemLink(a.object_type, a.object_id, a.object_label),
          note: a.note,
          at: whenAt(a.created_at, now),
          iso: a.created_at,
        };
      }),
    },
    { headers: staff.headers },
  );
}

export function meta() {
  return [{ title: "Activity | Bezaleel Studio" }, { name: "robots", content: "noindex" }];
}

function pageLink(f: ActivityFilters, page: number): string {
  const params = new URLSearchParams();
  for (const key of ["q", "actor", "action", "type", "from", "to"] as const) {
    if (f[key]) params.set(key, f[key]);
  }
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return `/dashboard/activity${query ? `?${query}` : ""}`;
}

export default function ActivityPage({ loaderData }: Route.ComponentProps) {
  const { filters, people, count, rows, hasNext, hasPrevious } = loaderData;
  const liveSearch = useLiveSearch(filters.q);
  const navigation = useNavigation();
  const loading = navigation.state === "loading" && navigation.location.pathname === "/dashboard/activity";
  const filtered = Boolean(filters.q || filters.actor || filters.action || filters.type || filters.from || filters.to);
  const first = (filters.page - 1) * ACTIVITY_PAGE_SIZE + 1;
  const last = first + rows.length - 1;

  return (
    <div className="grid gap-[clamp(16px,2vw,24px)]">
      <header className="dash-head">
        <div>
          <p className="site-kicker">Site</p>
          <h1 className="dash-title">Activity</h1>
          <p className="dash-head-sub">Every change made in the dashboard: who made it, to what, and when. Newest first.</p>
        </div>
      </header>

      {/* Keyed by the menus and dates, so Clear and the back button reset them; the search box follows the URL itself. */}
      <Form
        key={`${filters.actor}|${filters.action}|${filters.type}|${filters.from}|${filters.to}`}
        method="get"
        className="panel activity-filters"
        role="search"
        aria-label="Filter activity"
      >
        <div className="field activity-search">
          <label htmlFor="q">Search</label>
          <input id="q" name="q" type="search" defaultValue={filters.q} {...liveSearch} placeholder="Item name or note" className="input" />
        </div>
        {people ? (
          <div className="field">
            <label htmlFor="actor">Who</label>
            <select id="actor" name="actor" defaultValue={filters.actor} className="input">
              <option value="">Everyone</option>
              {people.map((p) => (
                <option key={p.id} value={String(p.id)}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
        ) : null}
        <div className="field">
          <label htmlFor="action">What they did</label>
          <select id="action" name="action" defaultValue={filters.action} className="input">
            <option value="">Any change</option>
            {ACTIVITY_ACTIONS.map((a) => (
              <option key={a} value={a}>
                {ACTION_LABEL[a]}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="type">Item</label>
          <select id="type" name="type" defaultValue={filters.type} className="input">
            <option value="">Any item</option>
            {ACTIVITY_TYPES.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div className="field activity-date">
          <label htmlFor="from">From</label>
          <input id="from" name="from" type="date" defaultValue={filters.from} className="input" />
        </div>
        <div className="field activity-date">
          <label htmlFor="to">To</label>
          <input id="to" name="to" type="date" defaultValue={filters.to} className="input" />
        </div>
        <div className="activity-buttons">
          <button type="submit" className="btn btn-ink">
            Show
          </button>
          {filtered ? (
            <Link to="/dashboard/activity" className="btn btn-ghost">
              Clear
            </Link>
          ) : null}
        </div>
      </Form>

      <section className="panel" aria-labelledby="activity-count" aria-busy={loading || undefined}>
        <div className="flex flex-wrap items-baseline justify-between gap-3 pb-2">
          <h2 id="activity-count" className="dash-h2">
            {count === 1 ? "1 change" : `${count} changes`}
          </h2>
          {rows.length ? (
            <p className="text-sm text-fg-2">
              Showing {first} to {last}
            </p>
          ) : null}
        </div>

        {rows.length ? (
          <ol className="activity-list">
            {rows.map((row) => (
              <li key={row.id} className="activity-row">
                <span className="activity-dot" data-action={row.action} aria-hidden="true" />
                <div className="min-w-0">
                  <p className="break-words">
                    <span className="font-medium">{row.actor}</span> {row.verb}
                    {row.item ? (
                      <>
                        {" "}
                        {row.href ? (
                          <Link to={row.href} className="activity-item">
                            {row.item}
                          </Link>
                        ) : (
                          <span className="activity-item" data-plain>
                            {row.item}
                          </span>
                        )}
                      </>
                    ) : null}
                  </p>
                  {row.type || row.note ? (
                    <p className="text-sm text-fg-2 break-words">{[row.type, row.note].filter(Boolean).join(" · ")}</p>
                  ) : null}
                </div>
                <time dateTime={row.iso} className="activity-when">
                  {row.at}
                </time>
              </li>
            ))}
          </ol>
        ) : (
          <p className="dash-empty">
            {filtered ? "Nothing matches these filters. Try a wider date range or clear them." : "Nothing has been changed yet."}
          </p>
        )}

        {hasPrevious || hasNext ? (
          <nav className="flex justify-between gap-3 pt-4" aria-label="Pages of activity">
            {hasPrevious ? (
              <Link to={pageLink(filters, filters.page - 1)} className="btn btn-ghost">
                Newer
              </Link>
            ) : (
              <span />
            )}
            {hasNext ? (
              <Link to={pageLink(filters, filters.page + 1)} className="btn btn-ghost">
                Older
              </Link>
            ) : null}
          </nav>
        ) : null}
      </section>
    </div>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return <DashboardError error={error} />;
}
