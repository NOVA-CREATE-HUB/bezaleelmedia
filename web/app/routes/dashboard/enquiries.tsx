import { data, Form, Link, redirect, useNavigation } from "react-router";

import type { Route } from "./+types/enquiries";
import { DashboardError } from "~/components/dashboard/DashboardError";
import { ApiError } from "~/lib/api/client.server";
import { requireStaff } from "~/lib/auth/session.server";
import { apiQuery, listEnquiries, readFilters } from "~/lib/dashboard/enquiries.server";
import {
  ENQUIRY_KIND_LABEL,
  ENQUIRY_KINDS,
  ENQUIRY_STATUS_LABEL,
  ENQUIRY_STATUSES,
  PAGE_SIZE,
  statusLabel,
} from "~/lib/dashboard/enquiry-labels";
import { when } from "~/lib/dashboard/format";

/*
 * /dashboard/enquiries: every booking and contact message, newest first
 * (GET /dashboard/enquiries/). All staff roles see the inbox; the export
 * button shows only for roles with can_export (Publisher, Administrator),
 * and the export route checks it again.
 */

export async function loader({ request }: Route.LoaderArgs) {
  const staff = await requireStaff(request);
  const filters = readFilters(new URL(request.url));
  let page;
  try {
    page = await listEnquiries(staff, filters);
  } catch (error) {
    // A page past the end (e.g. after filtering): back to the first page.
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
      count: page.count,
      hasNext: Boolean(page.next),
      hasPrevious: Boolean(page.previous),
      canExport: staff.me.permissions.can_export,
      exportQuery: apiQuery(filters),
      rows: page.results.map((e) => ({
        id: e.id,
        reference: e.reference,
        name: e.name,
        about: [e.service_title || e.kind_label, e.budget_label].filter(Boolean).join(" · "),
        status: e.status,
        assignee: e.assigned_to_name,
        received: when(e.created_at, now),
        demo: e.is_demo,
      })),
    },
    { headers: staff.headers },
  );
}

export function meta() {
  return [{ title: "Enquiries | Bezaleel Studio" }, { name: "robots", content: "noindex" }];
}

function pageLink(filters: Route.ComponentProps["loaderData"]["filters"], page: number): string {
  const params = new URLSearchParams();
  if (filters.status) params.set("status", filters.status);
  if (filters.kind) params.set("kind", filters.kind);
  if (filters.q) params.set("q", filters.q);
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return `/dashboard/enquiries${query ? `?${query}` : ""}`;
}

export default function Enquiries({ loaderData }: Route.ComponentProps) {
  const { filters, count, rows, hasNext, hasPrevious, canExport, exportQuery } = loaderData;
  const navigation = useNavigation();
  const loading = navigation.state === "loading" && navigation.location.pathname === "/dashboard/enquiries";
  const filtered = Boolean(filters.status || filters.kind || filters.q);
  const first = (filters.page - 1) * PAGE_SIZE + 1;
  const last = first + rows.length - 1;

  return (
    <div className="grid gap-[clamp(20px,2.4vw,32px)]">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="grid justify-items-start gap-3">
          <p className="eb">Enquiries</p>
          <h1 className="dash-title">Inbox</h1>
          <p className="sub max-w-[52ch] text-fg-2">Bookings and messages from the website, newest first.</p>
        </div>
        {canExport ? (
          <div className="flex flex-wrap gap-2">
            <a className="btn btn-ghost" href={`/dashboard/enquiries/export?format=xlsx${exportQuery ? `&${exportQuery}` : ""}`}>
              Export to Excel
            </a>
            <a className="btn btn-ghost" href={`/dashboard/enquiries/export?format=csv${exportQuery ? `&${exportQuery}` : ""}`}>
              Export CSV
            </a>
          </div>
        ) : null}
      </header>

      {/* Keyed by the filters, so "Clear" and the back button reset the fields too. */}
      <Form
        key={`${filters.status}|${filters.kind}|${filters.q}`}
        method="get"
        className="panel inbox-filters"
        role="search"
        aria-label="Filter enquiries"
      >
        <div className="field">
          <label htmlFor="q">Search</label>
          <input
            id="q"
            name="q"
            type="search"
            defaultValue={filters.q}
            placeholder="Name, email, phone or reference"
            className="input"
          />
        </div>
        <div className="field">
          <label htmlFor="status">Status</label>
          <select id="status" name="status" defaultValue={filters.status} className="input">
            <option value="">All statuses</option>
            {ENQUIRY_STATUSES.map((s) => (
              <option key={s} value={s}>
                {ENQUIRY_STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="kind">Type</label>
          <select id="kind" name="kind" defaultValue={filters.kind} className="input">
            <option value="">Bookings and contact</option>
            {ENQUIRY_KINDS.map((k) => (
              <option key={k} value={k}>
                {ENQUIRY_KIND_LABEL[k]}
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-end gap-2">
          <button type="submit" className="btn btn-ink h-[52px] px-6">
            Show
          </button>
          {filtered ? (
            <Link to="/dashboard/enquiries" className="btn btn-ghost h-[52px] px-5">
              Clear
            </Link>
          ) : null}
        </div>
      </Form>

      <section className="panel" aria-labelledby="results" aria-busy={loading || undefined}>
        <div className="flex flex-wrap items-baseline justify-between gap-3 pb-2">
          <h2 id="results" className="dash-h2">
            {count === 1 ? "1 enquiry" : `${count} enquiries`}
          </h2>
          {rows.length ? (
            <p className="text-sm text-fg-2">
              Showing {first} to {last}
            </p>
          ) : null}
        </div>

        {rows.length ? (
          <ul>
            {rows.map((row) => (
              <li key={row.id}>
                <Link to={`/dashboard/enquiries/${row.id}`} className="work-row work-link">
                  <span className="min-w-0">
                    <span className="block font-medium break-words">
                      {row.name} <span className="ref">{row.reference}</span>
                      {row.demo ? <span className="dash-demo">Demo</span> : null}
                    </span>
                    <span className="block text-sm text-fg-2">
                      {row.about ? `${row.about} · ` : ""}Received {row.received}
                      {row.assignee ? ` · With ${row.assignee}` : ""}
                    </span>
                  </span>
                  <span className="status-chip" data-status={row.status}>
                    {statusLabel(row.status)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="dash-empty">
            {filtered
              ? "No enquiries match these filters."
              : "No enquiries yet. Bookings and messages from the website will appear here."}
          </p>
        )}

        {hasPrevious || hasNext ? (
          <nav className="flex justify-between gap-3 pt-4" aria-label="Pages">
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
