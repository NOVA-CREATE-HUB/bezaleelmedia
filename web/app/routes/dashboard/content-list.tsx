import { data, Form, Link, redirect, useNavigation } from "react-router";
import { useLiveSearch } from "~/lib/dashboard/useLiveSearch";

import type { Route } from "./+types/content-list";
import { DashboardError } from "~/components/dashboard/DashboardError";
import { ApiError } from "~/lib/api/client.server";
import { requireStaff } from "~/lib/auth/session.server";
import { LIST_PAGE_SIZE, STATUS_LABEL, STATUS_TABS, TYPES } from "~/lib/dashboard/content";
import { listContent, readListFilters, statusCounts, toRow, typeFrom } from "~/lib/dashboard/content.server";

/*
 * /dashboard/content/:type: every project, service, page, testimonial or
 * client, latest first (GET /dashboard/{type}/). Status tabs for the types
 * with a review step, a search box, and pages of 20. Every staff role can
 * open these; what each can change is decided in the editor (and the API).
 */

export async function loader({ request, params }: Route.LoaderArgs) {
  const def = typeFrom(params.type);
  const staff = await requireStaff(request);
  const url = new URL(request.url);
  const filters = readListFilters(url, def);
  let page;
  let counts: Record<string, number | null>;
  try {
    [page, counts] = await Promise.all([listContent(staff, def, filters), statusCounts(staff, def, filters.q)]);
  } catch (error) {
    // A page past the end (after a search, say): back to the first page.
    if (error instanceof ApiError && error.status === 404 && filters.page > 1) {
      url.searchParams.delete("page");
      throw redirect(`${url.pathname}${url.search}`, { headers: staff.headers });
    }
    throw error;
  }
  const now = new Date();
  return data(
    {
      type: def.type,
      filters,
      counts,
      count: page.count,
      hasNext: Boolean(page.next),
      hasPrevious: Boolean(page.previous),
      rows: page.results.map((r) => toRow(def, r, now)),
      deleted: url.searchParams.get("deleted") ?? "",
    },
    { headers: staff.headers },
  );
}

export function meta({ loaderData }: Route.MetaArgs) {
  const label = loaderData ? TYPES[loaderData.type].plural : "Content";
  return [{ title: `${label} | Bezaleel Studio` }, { name: "robots", content: "noindex" }];
}

function link(type: string, status: string, q: string, page = 1): string {
  const params = new URLSearchParams();
  if (status) params.set("status", status);
  if (q) params.set("q", q);
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return `/dashboard/content/${type}${query ? `?${query}` : ""}`;
}

export default function ContentList({ loaderData }: Route.ComponentProps) {
  const { type, filters, counts, count, rows, hasNext, hasPrevious, deleted } = loaderData;
  const liveSearch = useLiveSearch(filters.q);
  const def = TYPES[type];
  const navigation = useNavigation();
  const loading = navigation.state === "loading" && navigation.location.pathname === `/dashboard/content/${type}`;
  const first = (filters.page - 1) * LIST_PAGE_SIZE + 1;
  const last = first + rows.length - 1;
  const filtered = Boolean(filters.status || filters.q);
  const noun = def.noun;

  return (
    <div className="grid gap-[clamp(20px,2.4vw,32px)]">
      <header className="dash-head">
        <div>
          <h1 className="dash-title">{def.plural}</h1>
          <p className="dash-head-sub">{def.intro}</p>
        </div>
        <div className="dash-actions">
          <Link to={`/dashboard/content/${type}/new`} className="btn btn-primary content-new">
            New {noun}
          </Link>
        </div>
      </header>

      {deleted ? (
        <p role="status" className="dash-success">
          Deleted “{deleted}”.
        </p>
      ) : null}

      {def.workflow ? (
        <nav aria-label={`${def.plural} by status`} className="content-tabs">
          <ul>
            {STATUS_TABS.map(([status, label]) => {
              const current = filters.status === status;
              const n = counts[status];
              return (
                <li key={status || "all"}>
                  <Link to={link(type, status, filters.q)} aria-current={current ? "page" : undefined} className="pick content-tab">
                    {label}
                    {typeof n === "number" ? <span className="content-tab-count">{n}</span> : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      ) : null}

      <Form method="get" className="content-search" role="search" aria-label={`Search ${def.plural.toLowerCase()}`}>
        {filters.status ? <input type="hidden" name="status" value={filters.status} /> : null}
        <label htmlFor="q" className="sr-only">
          Search
        </label>
        <input id="q" name="q" type="search" defaultValue={filters.q} {...liveSearch} className="input" placeholder={`Search ${def.plural.toLowerCase()}`} />
        <button type="submit" className="btn btn-secondary">
          Search
        </button>
        {filters.q ? (
          <Link to={link(type, filters.status, "")} className="btn btn-secondary">
            Clear
          </Link>
        ) : null}
      </Form>

      <section className="panel content-results" aria-labelledby="results" aria-busy={loading || undefined}>
        <div className="flex flex-wrap items-baseline justify-between gap-3 pb-2">
          <h2 id="results" className="dash-h2">
            {count === 1 ? `1 ${noun}` : `${count} ${def.plural.toLowerCase()}`}
            {filters.status ? <span className="sr-only">, {STATUS_LABEL[filters.status]}</span> : null}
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
                <Link to={`/dashboard/content/${type}/${row.id}`} className="work-row work-link content-row">
                  <span className="content-thumb" aria-hidden="true">
                    {row.thumb ? <img src={row.thumb} alt="" loading="lazy" /> : null}
                  </span>
                  <span className="min-w-0">
                    <span className="block font-medium break-words">
                      {row.name}
                    </span>
                    <span className="block text-sm break-words text-fg-2">
                      {[row.fromCustomer ? "From a customer" : "", row.detail, row.updated].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  {row.status ? (
                    <span className="status-chip" data-status={row.status}>
                      {STATUS_LABEL[row.status] ?? row.status}
                    </span>
                  ) : null}
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <div className="grid justify-items-start gap-4 py-2">
            <p className="dash-empty">
              {filtered ? `No ${def.plural.toLowerCase()} match. Try another search or status.` : def.empty}
            </p>
            {!filtered ? (
              <Link to={`/dashboard/content/${type}/new`} className="btn btn-secondary">
                Add a {noun}
              </Link>
            ) : null}
          </div>
        )}

        {hasPrevious || hasNext ? (
          <nav className="flex justify-between gap-3 pt-4" aria-label="Pages">
            {hasPrevious ? (
              <Link to={link(type, filters.status, filters.q, filters.page - 1)} className="btn btn-secondary">
                Previous page
              </Link>
            ) : (
              <span />
            )}
            {hasNext ? (
              <Link to={link(type, filters.status, filters.q, filters.page + 1)} className="btn btn-secondary">
                Next page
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
