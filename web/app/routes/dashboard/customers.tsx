import { data, Form, Link } from "react-router";
import { useLiveSearch } from "~/lib/dashboard/useLiveSearch";

import type { Route } from "./+types/customers";
import { DashboardError } from "~/components/dashboard/DashboardError";
import { PageHead } from "~/components/dashboard/site/fields";
import { staffGet } from "~/lib/api/staff.server";
import { requireStaff } from "~/lib/auth/session.server";
import { statusLabel } from "~/lib/dashboard/enquiry-labels";
import { when } from "~/lib/dashboard/format";
import {
  accountBookingsSchema,
  allowOnly,
  customerPageSchema,
  type AccountBooking,
} from "~/lib/dashboard/site.server";

/*
 * /dashboard/customers: the client accounts and their bookings
 * (GET customers/, Publisher and Administrator: can_manage_customers).
 * Bookings come from one enquiries call (has_account=true), grouped under
 * each customer, so the page is two requests however many customers there
 * are.
 */

const PAGE_SIZE = 25;

export async function loader({ request }: Route.LoaderArgs) {
  const staff = await requireStaff(request);
  allowOnly(staff, (p) => p.can_manage_customers);
  const url = new URL(request.url);
  const q = (url.searchParams.get("q") ?? "").trim().slice(0, 100);
  const page = Math.max(1, Number(url.searchParams.get("page")) || 1);
  const query = new URLSearchParams({ page: String(page), page_size: String(PAGE_SIZE) });
  if (q) query.set("search", q);

  const [customers, bookings] = await Promise.all([
    staffGet(staff, `/dashboard/customers/?${query}`, customerPageSchema),
    staffGet(staff, "/dashboard/enquiries/?has_account=true&page_size=200", accountBookingsSchema).then(
      (r) => r.results,
      (error) => {
        console.error("[customers] bookings failed:", error);
        return null;
      },
    ),
  ]);

  const byCustomer: Record<number, AccountBooking[]> = {};
  for (const b of bookings ?? []) {
    if (b.customer === null) continue;
    (byCustomer[b.customer] ??= []).push(b);
  }

  return data(
    {
      q,
      page,
      count: customers.count,
      hasNext: Boolean(customers.next),
      hasPrevious: Boolean(customers.previous),
      bookingsFailed: bookings === null,
      customers: customers.results.map((c) => ({
        ...c,
        joined: when(c.date_joined),
        lastBooking: c.last_booking_at ? when(c.last_booking_at) : "",
        list: (byCustomer[c.id] ?? []).map((b) => ({ ...b, received: when(b.created_at) })),
      })),
    },
    { headers: staff.headers },
  );
}

export function meta() {
  return [{ title: "Customers | Bezaleel Studio" }, { name: "robots", content: "noindex" }];
}

function pageLink(q: string, page: number) {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (page > 1) params.set("page", String(page));
  const s = params.toString();
  return `/dashboard/customers${s ? `?${s}` : ""}`;
}

export default function CustomersPage({ loaderData }: Route.ComponentProps) {
  const { q, page, count, hasNext, hasPrevious, customers, bookingsFailed } = loaderData;
  const liveSearch = useLiveSearch(q);
  const heading = `${count} ${count === 1 ? "customer" : "customers"}`;

  return (
    <div className="grid gap-[clamp(16px,2vw,24px)]">
      <PageHead
        eyebrow="Site"
        title="Customers"
        intro="People who made an account to follow their bookings. Open a booking to reply, send a quote or update its status."
      />

      <Form method="get" className="panel site-search" role="search">
        <div className="field grow">
          <label htmlFor="q">Search</label>
          <input id="q" name="q" type="search" className="input" defaultValue={q} {...liveSearch} placeholder="Name, email or organisation" />
        </div>
        <button type="submit" className="btn btn-ink">
          Search
        </button>
        {q ? (
          <Link to="/dashboard/customers" className="btn btn-ghost">
            Clear
          </Link>
        ) : null}
      </Form>

      <section className="grid gap-3" aria-labelledby="customer-count">
        <h2 id="customer-count" className="dash-h2">
          {heading}
        </h2>
        {bookingsFailed ? <p className="dash-note">Bookings couldn't load just now, so only the totals show. Refresh to try again.</p> : null}
        {customers.length ? (
          <ul className="customer-list">
            {customers.map((c) => (
              <li key={c.id} className="panel customer">
                <div className="customer-head">
                  <div className="min-w-0">
                    <p className="font-medium break-words">
                      {c.name || c.email}
                      {!c.is_active ? <span className="status-chip ml-2" data-status="draft">Account closed</span> : null}
                    </p>
                    <p className="text-sm text-fg-2 break-all">
                      <a className="underline underline-offset-4" href={`mailto:${c.email}`}>
                        {c.email}
                      </a>
                      {c.phone ? ` · ${c.phone}` : ""}
                      {c.organisation ? ` · ${c.organisation}` : ""}
                    </p>
                  </div>
                  <dl className="customer-facts">
                    <div>
                      <dt>Bookings</dt>
                      <dd>{c.bookings}</dd>
                    </div>
                    <div>
                      <dt>Joined</dt>
                      <dd>{c.joined}</dd>
                    </div>
                    <div>
                      <dt>Email</dt>
                      <dd>{c.email_verified ? "Confirmed" : "Not confirmed yet"}</dd>
                    </div>
                  </dl>
                </div>
                {c.list.length ? (
                  <ul className="grid">
                    {c.list.map((b) => (
                      <li key={b.id}>
                        <Link to={`/dashboard/enquiries/${b.id}`} className="work-row work-link">
                          <span className="min-w-0">
                            <span className="block font-medium">
                              <span className="ref">{b.reference}</span> {b.service_title || b.kind_label || "Enquiry"}
                            </span>
                            <span className="block text-sm text-fg-2">Received {b.received}</span>
                          </span>
                          <span className="status-chip" data-status={b.status}>
                            {statusLabel(b.status)}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : !bookingsFailed && c.bookings === 0 ? (
                  <p className="text-sm text-fg-2">No bookings yet.</p>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="panel dash-empty">
            {q ? "No customers match this search." : "No customer accounts yet. Clients can make one after they book."}
          </p>
        )}
      </section>

      {hasPrevious || hasNext ? (
        <nav aria-label="Pages of customers" className="flex flex-wrap items-center gap-3">
          {hasPrevious ? (
            <Link to={pageLink(q, page - 1)} className="btn btn-ghost">
              Previous page
            </Link>
          ) : null}
          <span className="text-sm text-fg-2">Page {page}</span>
          {hasNext ? (
            <Link to={pageLink(q, page + 1)} className="btn btn-ghost">
              Next page
            </Link>
          ) : null}
        </nav>
      ) : null}
    </div>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return <DashboardError error={error} />;
}
