import { Link } from "react-router";

import type { Route } from "./+types/portfolio";
import { SmartLink } from "~/components/layout/SmartLink";
import { ClosingCta } from "~/components/page/ClosingCta";
import { PageHero } from "~/components/page/PageHero";
import { ProjectCard } from "~/components/page/ProjectCard";
import { apiGet } from "~/lib/api/client.server";
import { MEDIUMS, projectsPageSchema, servicesSchema } from "~/lib/api/schemas";
import { BOOKING_CTA } from "~/lib/nav";
import { buildMeta } from "~/lib/seo";

export const handle = { navTone: "dark" };

/** The API's page size for /projects/. */
const PAGE_SIZE = 9;

export async function loader({ request }: Route.LoaderArgs) {
  const params = new URL(request.url).searchParams;
  // Only values the API accepts reach it; anything else shows everything.
  const medium = MEDIUMS.some((m) => m.value === params.get("medium"))
    ? params.get("medium")!
    : "";
  const service = /^[a-z0-9-]+$/.test(params.get("service") ?? "")
    ? params.get("service")!
    : "";
  const page = Math.max(1, Number.parseInt(params.get("page") ?? "1", 10) || 1);

  const query = new URLSearchParams();
  if (service) query.set("service", service);
  if (medium) query.set("medium", medium);
  query.set("page", String(page));

  const [projects, services] = await Promise.all([
    // A page past the end answers 404; show the empty state instead.
    apiGet(`/projects/?${query}`, projectsPageSchema).catch(
      (error: unknown) => {
        if (page > 1)
          return { count: 0, next: null, previous: null, results: [] };
        throw error;
      },
    ),
    apiGet("/services/", servicesSchema),
  ]);
  return { projects, services, filters: { medium, service, page } };
}

export function meta({ matches, location }: Route.MetaArgs) {
  return buildMeta(
    { matches, location },
    {
      fallbackTitle: "Our work",
      fallbackDescription:
        "Films, photographs and live broadcasts for brands, leaders and families across Ghana. Browse the portfolio by medium and service.",
      crumbs: [{ name: "Work", path: "/portfolio" }],
    },
  );
}

type Filters = { medium: string; service: string; page: number };

/** A link to the same page with some filters changed; changing a filter goes back to page 1. */
function href(current: Filters, change: Partial<Filters>): string {
  const next = { ...current, page: 1, ...change };
  const q = new URLSearchParams();
  if (next.medium) q.set("medium", next.medium);
  if (next.service) q.set("service", next.service);
  if (next.page > 1) q.set("page", String(next.page));
  const s = q.toString();
  return s ? `/portfolio?${s}` : "/portfolio";
}

/*
 * The first project is twice the size; the last one stretches so the grid
 * always ends on a full row (3 columns on laptops, 2 on tablets), never a
 * uniform wall of identical cards and never a hole.
 */
function tail(count: number, index: number) {
  if (index !== count - 1 || index === 0) return {};
  const lg =
    (count + 3) % 3 === 0 ? undefined : (count + 3) % 3 === 2 ? "wide" : "full";
  const sm = (count + 1) % 2 === 0 ? undefined : "wide";
  return { "data-lg": lg, "data-sm": sm };
}

export default function Portfolio({ loaderData }: Route.ComponentProps) {
  const { projects, services, filters } = loaderData;
  const items = projects.results;
  const pages = Math.max(1, Math.ceil(projects.count / PAGE_SIZE));
  const filtered = Boolean(filters.medium || filters.service);
  const serviceTitle = services.find((s) => s.slug === filters.service)?.title;

  return (
    <>
      <PageHero
        eyebrow="Work"
        title="Selected work"
        sub="Films, photographs and live broadcasts for brands, leaders and families across Ghana."
        actions={
          <>
            <SmartLink to={BOOKING_CTA.href} className="btn btn-lg btn-lime">
              {BOOKING_CTA.label}
            </SmartLink>
            <SmartLink
              to="/showreel"
              className="btn btn-lg btn-ghost text-white"
            >
              Watch the showreel
            </SmartLink>
          </>
        }
        overWidth="narrow"
        over={
          <nav className="work-filters" aria-label="Filter the work">
            <div className="work-filters-row">
              <p className="eb">Medium</p>
              <div className="seg">
                <Link to={href(filters, { medium: "" })} data-track="filter" data-track-filter="medium" aria-current={!filters.medium ? "page" : undefined} preventScrollReset>
                  All
                </Link>
                {MEDIUMS.map((m) => (
                  <Link
                    key={m.value}
                    to={href(filters, { medium: m.value })}
                    data-track="filter"
                    data-track-filter="medium"
                    data-track-value={m.value}
                    aria-current={filters.medium === m.value ? "page" : undefined}
                    preventScrollReset
                  >
                    {m.label}
                  </Link>
                ))}
              </div>
            </div>
            <div className="work-filters-row">
              <p className="eb">Service</p>
              <ul className="work-chips">
                <li>
                  <Link to={href(filters, { service: "" })} data-track="filter" data-track-filter="service" aria-current={!filters.service ? "page" : undefined} preventScrollReset>
                    Every service
                  </Link>
                </li>
                {services.map((s) => (
                  <li key={s.slug}>
                    <Link
                      to={href(filters, { service: s.slug })}
                      data-track="filter"
                      data-track-filter="service"
                      data-track-value={s.slug}
                      aria-current={filters.service === s.slug ? "page" : undefined}
                      preventScrollReset
                    >
                      {s.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </nav>
        }
      />

      <section
        className="w mt-[clamp(48px,6vw,96px)]"
        aria-labelledby="results-heading"
      >
        <div className="mb-[clamp(20px,2.4vw,32px)] flex flex-wrap items-baseline justify-between gap-3">
          <h2
            id="results-heading"
            className="text-[clamp(20px,1.8vw,26px)] font-medium tracking-tight"
          >
            {filtered
              ? [
                  serviceTitle,
                  MEDIUMS.find((m) => m.value === filters.medium)?.label,
                ]
                  .filter(Boolean)
                  .join(", ")
              : "All projects"}
          </h2>
          <p className="eb" aria-live="polite">
            {projects.count === 1 ? "1 project" : `${projects.count} projects`}
          </p>
        </div>

        {items.length ? (
          <ul className="work-grid">
            {items.map((project, i) => (
              <li
                key={project.slug}
                data-big={i === 0 ? "" : undefined}
                {...tail(items.length, i)}
              >
                <ProjectCard
                  project={project}
                  sizes={
                    i === 0
                      ? "(min-width: 1024px) 860px, 100vw"
                      : "(min-width: 1024px) 430px, (min-width: 640px) 50vw, 100vw"
                  }
                />
              </li>
            ))}
          </ul>
        ) : (
          <div className="card grid justify-items-start gap-4 p-[clamp(24px,4vw,56px)]">
            <p className="h3">Nothing here yet.</p>
            <p className="max-w-[44ch] text-fg-2">
              We have no published projects that match this filter. Try another
              one, or see everything we have made.
            </p>
            <Link to="/portfolio" className="btn btn-ink mt-2">
              See all work
            </Link>
          </div>
        )}

        {pages > 1 ? (
          <nav
            className="mt-[clamp(28px,3vw,44px)] flex items-center justify-between gap-4"
            aria-label="Pages"
          >
            {filters.page > 1 ? (
              <Link
                to={href(filters, { page: filters.page - 1 })}
                className="btn btn-soft"
                rel="prev"
              >
                ← Previous
              </Link>
            ) : (
              <span />
            )}
            <p className="eb">
              Page {filters.page} of {pages}
            </p>
            {filters.page < pages ? (
              <Link
                to={href(filters, { page: filters.page + 1 })}
                className="btn btn-soft"
                rel="next"
              >
                Next →
              </Link>
            ) : (
              <span />
            )}
          </nav>
        ) : null}

        {items.some((p) => p.is_demo) ? (
          <p className="eb mt-6">
            Sample projects for this demo. Real work is published from the
            studio dashboard.
          </p>
        ) : null}
      </section>

      <ClosingCta
        title="Planning something like this?"
        secondary={{ label: "Watch the showreel", href: "/showreel" }}
      />
    </>
  );
}
