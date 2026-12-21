import type { ReactNode } from "react";
import { data, Form, Link, useNavigation } from "react-router";

import type { Route } from "./+types/analytics";
import { BarList, DailyChart, FunnelChart, SegmentBar } from "~/components/dashboard/analytics/Charts";
import { DashboardError } from "~/components/dashboard/DashboardError";
import { requireStaff } from "~/lib/auth/session.server";
import {
  count,
  countryName,
  duration,
  fieldName,
  hours,
  METRIC_LABEL,
  metricValue,
  percent,
  periodHref,
  periodLabel,
  PRESETS,
  readPeriod,
  SEVERITY_LABEL,
  sourceName,
  STEP_LABEL,
  trend,
  type ExportView,
  type MetricKey,
  type Period,
} from "~/lib/dashboard/analytics";
import { loadAnalytics, type AnalyticsData } from "~/lib/dashboard/analytics.server";
import { statusLabel } from "~/lib/dashboard/enquiry-labels";
import { cedis } from "~/lib/dashboard/site";

/*
 * /dashboard/analytics: how the website is doing, for every staff role.
 * One page with a section per backend view (overview, acquisition,
 * content, booking funnel, engagement, enquiries, customers), insight cards
 * and the number on the site now. The period lives in the address
 * (?days=7|30|90 or ?from=&to=, compare=off), so it can be shared and the
 * back button works. Publishers and Administrators can download each
 * section as CSV (/dashboard/analytics/export).
 */

export async function loader({ request }: Route.LoaderArgs) {
  const staff = await requireStaff(request);
  const period = readPeriod(new URL(request.url).searchParams);
  const sections = await loadAnalytics(staff, period);
  return data(
    { period, canExport: staff.me.permissions.can_export_analytics, ...sections },
    { headers: staff.headers },
  );
}

export function meta() {
  return [{ title: "Analytics | Bezaleel Studio" }, { name: "robots", content: "noindex" }];
}

const SECTIONS = [
  ["insights", "Insights"],
  ["overview", "Overview"],
  ["acquisition", "Where visitors come from"],
  ["content", "Content"],
  ["funnel", "Booking form"],
  ["engagement", "Engagement"],
  ["enquiries", "Enquiries and revenue"],
  ["customers", "Customers"],
] as const;

function exportHref(period: Period, view: ExportView) {
  const q = periodHref(period, {}).split("?")[1];
  return `/dashboard/analytics/export?view=${view}${q ? `&${q}` : ""}`;
}

function Section({
  id,
  title,
  intro,
  failed,
  exportTo,
  children,
}: {
  id: string;
  title: string;
  intro?: string;
  failed: boolean;
  exportTo?: string | null;
  children: ReactNode;
}) {
  return (
    <section id={id} className="ana-section" aria-labelledby={`${id}-title`}>
      <div className="ana-section-head">
        <div>
          <h2 id={`${id}-title`} className="dash-h2">
            {title}
          </h2>
          {intro ? <p className="ana-section-sub">{intro}</p> : null}
        </div>
        {exportTo && !failed ? (
          <a className="btn btn-secondary ana-export" href={exportTo} download>
            Download CSV<span className="sr-only"> of {title.toLowerCase()}</span>
          </a>
        ) : null}
      </div>
      {failed ? (
        <p className="panel ana-failed" role="status">
          This part didn't load just now. The rest of the page is up to date; refresh to try again.
        </p>
      ) : (
        children
      )}
    </section>
  );
}

function Card({ title, children, wide }: { title: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className="panel ana-card" data-wide={wide || undefined}>
      <h3 className="ana-card-title">{title}</h3>
      {children}
    </div>
  );
}

function Figure({ label, value, note, accent }: { label: string; value: string; note?: ReactNode; accent?: boolean }) {
  return (
    <li className="stat ana-stat" data-accent={accent || undefined}>
      <span className="stat-label">{label}</span>
      <span className="stat-value">{value}</span>
      {note ? <span className="ana-stat-note">{note}</span> : null}
    </li>
  );
}

function TrendNote({ metric, change, previous }: { metric: string; change?: number | null; previous?: number | null }) {
  const t = trend(metric, change, previous);
  if (!t) return null;
  return (
    <span className="ana-trend" data-tone={t.tone}>
      {t.arrow !== "none" ? (
        <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" focusable="false">
          <path d={t.arrow === "up" ? "M5 1.5 9 8H1z" : "M5 8.5 1 2h8z"} fill="currentColor" />
        </svg>
      ) : null}
      {t.text}
    </span>
  );
}

const SEVERITY_ICON: Record<string, string> = {
  critical: "M12 7v6M12 16.5v.5",
  warning: "M12 7v6M12 16.5v.5",
  good: "M7.5 12.5l3 3 6-6.5",
  info: "M12 11v6M12 7.5v.5",
};

function InsightsSection({ insights }: { insights: AnalyticsData["insights"] }) {
  return (
    <Section id="insights" title="Insights" intro="What changed in this period, and what to do about it. Most urgent first." failed={!insights}>
      {insights?.cards.length ? (
        <ul className="ana-insights">
          {insights.cards.map((c) => (
            <li key={c.id} className="panel ana-insight" data-severity={c.severity}>
              <span className="ana-insight-tag">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" focusable="false">
                  <circle cx="12" cy="12" r="9" />
                  <path d={SEVERITY_ICON[c.severity] ?? SEVERITY_ICON.info} />
                </svg>
                {SEVERITY_LABEL[c.severity] ?? "Good to know"}
              </span>
              <h3 className="ana-insight-title">{c.title}</h3>
              <p className="ana-insight-text">{c.message}</p>
              {c.action ? <p className="ana-insight-action">{c.action}</p> : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="panel ana-empty-panel">Nothing stands out in this period. Insights show here once there are enough visits to say something useful.</p>
      )}
    </Section>
  );
}

function OverviewSection({ overview, realtime, period, canExport }: Pick<AnalyticsData, "overview" | "realtime"> & { period: Period; canExport: boolean }) {
  const onSite = realtime?.visitors ?? overview?.on_site_now ?? null;
  return (
    <Section
      id="overview"
      title="Overview"
      intro={period.compare ? "Each number against the period just before it, of the same length." : "The comparison with the previous period is off."}
      failed={!overview}
      exportTo={canExport ? exportHref(period, "overview") : null}
    >
      {overview ? (
        <>
          <ul className="ana-stats" aria-label="Headline numbers">
            {onSite !== null ? (
              <Figure
                label="On the site now"
                value={count(onSite)}
                note={<span className="ana-live">In the last 5 minutes</span>}
                accent
              />
            ) : null}
            {overview.metrics.map((m) => (
              <Figure
                key={m.key}
                label={METRIC_LABEL[m.key as MetricKey] ?? m.key}
                value={metricValue(m.key, m.value)}
                note={period.compare ? <TrendNote metric={m.key} change={m.change} previous={m.previous} /> : null}
              />
            ))}
          </ul>
          <div className="ana-grid">
            <Card title="Visitors each day" wide>
              <DailyChart series={overview.series} />
            </Card>
            {realtime?.top_pages.length ? (
              <Card title="Pages open now">
                <BarList
                  rows={realtime.top_pages.map((p) => ({ key: p.path, label: p.path || "/", value: p.views }))}
                  empty="Nobody is on the site right now."
                  unit="views"
                />
              </Card>
            ) : null}
          </div>
        </>
      ) : null}
    </Section>
  );
}


function AcquisitionSection({ acquisition, period, canExport }: Pick<AnalyticsData, "acquisition"> & { period: Period; canExport: boolean }) {
  const a = acquisition;
  const rows = (list: NonNullable<typeof a>["channels"], name: (n: string) => string) =>
    list.map((r) => ({
      key: r.name,
      label: name(r.name),
      value: r.sessions,
      note: r.enquiries ? `${r.enquiries} ${r.enquiries === 1 ? "enquiry" : "enquiries"}` : undefined,
    }));
  return (
    <Section
      id="acquisition"
      title="Where visitors come from"
      intro="Visits by channel, source, device and country, with the enquiries each one brought."
      failed={!a}
      exportTo={canExport ? exportHref(period, "acquisition") : null}
    >
      {a ? (
        <div className="ana-grid">
          <Card title="Channels">
            <BarList rows={rows(a.channels, sourceName)} empty="No visits in this period." unit="visits" />
          </Card>
          <Card title="Sources">
            <BarList rows={rows(a.sources, sourceName)} empty="No visits in this period." unit="visits" />
          </Card>
          <Card title="Devices">
            <BarList rows={rows(a.devices, sourceName)} empty="No visits in this period." unit="visits" />
          </Card>
          <Card title="Countries">
            <BarList rows={rows(a.countries, countryName)} empty="No visits in this period." unit="visits" />
          </Card>
          <Card title="First page of the visit">
            <BarList
              rows={a.landing_pages.map((p) => ({ key: p.path, label: p.path || "/", value: p.sessions }))}
              empty="No visits in this period."
              unit="visits"
            />
          </Card>
          <Card title="Campaigns">
            <BarList
              rows={a.campaigns.map((c) => ({ key: c.name, label: c.name, value: c.sessions, note: `${percent(c.conversion_rate)} enquired` }))}
              empty="No campaign links were used. Add utm_campaign to links you share to see them here."
              unit="visits"
            />
          </Card>
        </div>
      ) : null}
    </Section>
  );
}

const TYPE_LABEL: Record<string, string> = { project: "Project", service: "Service", post: "Journal post", page: "Page" };

function ContentSection({ content, period, canExport }: Pick<AnalyticsData, "content"> & { period: Period; canExport: boolean }) {
  const c = content;
  return (
    <Section
      id="content"
      title="Content"
      intro="The pages people read most, how often a card on a list was clicked when seen, and which pages led to enquiries."
      failed={!c}
      exportTo={canExport ? exportHref(period, "content") : null}
    >
      {c ? (
        <div className="ana-grid">
          <Card title="Most viewed" wide>
            {c.items.length ? (
              <div className="ana-table-wrap" role="region" tabIndex={0} aria-label="Most viewed pages">
                <table className="ana-table">
                  <thead>
                    <tr>
                      <th scope="col">Page</th>
                      <th scope="col">Views</th>
                      <th scope="col">Clicked when seen</th>
                      <th scope="col">Time engaged</th>
                      <th scope="col">Led to enquiries</th>
                    </tr>
                  </thead>
                  <tbody>
                    {c.items.map((i) => (
                      <tr key={`${i.type}-${i.id}`}>
                        <th scope="row">
                          <span className="ana-cell-title">{i.title || "Untitled"}</span>
                          <span className="ana-cell-sub">{TYPE_LABEL[i.type] ?? i.type}</span>
                        </th>
                        <td>{count(i.views)}</td>
                        <td>{i.impressions ? percent(i.click_through_rate) : "None shown"}</td>
                        <td>{duration(i.avg_session_engaged_seconds)}</td>
                        <td>{count(i.enquiry_sessions)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="ana-empty">No page views in this period yet.</p>
            )}
          </Card>
          <Card title="Content that led to enquiries">
            <BarList
              rows={c.content_that_converts.map((i) => ({ key: `${i.type}-${i.id}`, label: i.title || "Untitled", note: TYPE_LABEL[i.type], value: i.enquiry_sessions }))}
              empty="No enquiries came after a visit to a project, service or post in this period."
              unit="visits that enquired"
            />
          </Card>
          <Card title="How far people scrolled">
            <BarList
              rows={c.scroll_depth.map((s) => ({ key: String(s.percent), label: s.percent === 100 ? "To the end" : `${s.percent}% of the page`, value: s.count }))}
              empty="No scrolling recorded in this period."
              unit="page views"
            />
          </Card>
        </div>
      ) : null}
    </Section>
  );
}

function FunnelSection({ funnel, period, canExport }: Pick<AnalyticsData, "funnel"> & { period: Period; canExport: boolean }) {
  const f = funnel;
  return (
    <Section
      id="funnel"
      title="Booking form"
      intro="How many visits opened the Book a project form, started it and sent it, and where people stopped."
      failed={!f}
      exportTo={canExport ? exportHref(period, "funnel") : null}
    >
      {f ? (
        <div className="ana-grid">
          <Card title="From opening the form to sending it" wide>
            <FunnelChart
              steps={f.steps.map((s, i) => ({ key: s.step, label: STEP_LABEL[s.step] ?? s.step, sessions: s.sessions, dropOff: i === 0 ? null : (s.drop_off_rate ?? 0) }))}
            />
          </Card>
          <Card title="Last question before leaving">
            <BarList
              rows={f.abandoned_at.map((r) => ({ key: r.field, label: fieldName(r.field), value: r.count }))}
              empty="Nobody left the form part way in this period."
              unit="times"
            />
          </Card>
          <Card title="Questions answered">
            <BarList
              rows={f.fields.map((r) => ({ key: r.field, label: fieldName(r.field), value: r.sessions }))}
              empty="No answers recorded in this period."
              unit="visits"
            />
          </Card>
          <Card title="Mistakes people hit">
            <BarList
              rows={f.errors.map((r) => ({ key: `${r.field}-${r.rule}`, label: fieldName(r.field), note: r.rule ? `(${r.rule.replaceAll("_", " ")})` : undefined, value: r.count }))}
              empty="No form mistakes in this period."
              unit="times"
            />
          </Card>
        </div>
      ) : null}
    </Section>
  );
}

function EngagementSection({ engagement, period, canExport }: Pick<AnalyticsData, "engagement"> & { period: Period; canExport: boolean }) {
  const e = engagement;
  const list = (rows: NonNullable<typeof e>["cta_clicks"]) => rows.map((r) => ({ key: r.name, label: r.name || "Not named", value: r.count }));
  return (
    <Section
      id="engagement"
      title="Engagement"
      intro="Buttons pressed, links followed, videos watched and galleries opened."
      failed={!e}
      exportTo={canExport ? exportHref(period, "engagement") : null}
    >
      {e ? (
        <>
          <ul className="ana-stats" aria-label="Video and gallery">
            <Figure label="Videos played" value={count(e.video.plays)} />
            <Figure
              label="Videos watched to the end"
              value={count(e.video.completes)}
              note={e.video.plays ? `${percent(Math.round((e.video.completes / e.video.plays) * 1000) / 10)} of plays` : undefined}
            />
            <Figure label="Galleries opened" value={count(e.gallery.opens)} />
            <Figure label="Gallery photos viewed" value={count(e.gallery.images_viewed)} />
          </ul>
          <div className="ana-grid">
            <Card title="Buttons pressed">
              <BarList
                rows={e.cta_clicks.map((r) => ({ key: r.name, label: r.name || "Not named", value: r.count, note: r.click_rate ? `${percent(r.click_rate)} of visits` : undefined }))}
                empty="No button presses recorded in this period."
                unit="presses"
              />
            </Card>
            <Card title="Links to other sites">
              <BarList rows={list(e.outbound_clicks).map((r) => ({ ...r, label: sourceName(r.label) }))} empty="Nobody followed a link off the site in this period." unit="clicks" />
            </Card>
            <Card title="Filters used">
              <BarList
                rows={e.filters_used.map((r) => ({ key: `${r.filter}-${r.choice}`, label: r.choice || "All", note: r.filter ? `(${r.filter})` : undefined, value: r.count }))}
                empty="No list filters used in this period."
                unit="times"
              />
            </Card>
            <Card title="Shared to">
              <BarList rows={list(e.shares).map((r) => ({ ...r, label: sourceName(r.label) }))} empty="Nothing was shared in this period." unit="shares" />
            </Card>
          </div>
        </>
      ) : null}
    </Section>
  );
}

const PIPELINE_TONE: Record<string, number> = { new: 1, in_progress: 2, quoted: 3, booked: 4, completed: 5, closed: 0 };

function EnquiriesSection({ enquiries, period, canExport }: Pick<AnalyticsData, "enquiries"> & { period: Period; canExport: boolean }) {
  const q = enquiries;
  const rows = (list: NonNullable<typeof q>["by_service"], fallback: string) =>
    list.map((r, i) => ({ key: `${r.label}-${i}`, label: r.label || fallback, value: r.count }));
  return (
    <Section
      id="enquiries"
      title="Enquiries and revenue"
      intro="Enquiries that came in during this period, where they stand now, and the value of quotes clients accepted."
      failed={!q}
      exportTo={canExport ? exportHref(period, "enquiries") : null}
    >
      {q ? (
        <>
          <ul className="ana-stats" aria-label="Enquiry numbers">
            <Figure label="Enquiries" value={count(q.total)} />
            <Figure label="Sent a quote" value={percent(q.quote_rate)} note="of enquiries" />
            <Figure label="Booked" value={percent(q.booking_rate)} note="of enquiries" />
            <Figure label="Accepted quotes" value={cedis(q.quotes.accepted_value) || "GH₵ 0"} note={`${q.quotes.accepted} of ${q.quotes.sent} quotes, ${percent(q.quotes.win_rate)}`} />
            <Figure label="First reply" value={q.median_response_hours === null || q.median_response_hours === undefined ? "None yet" : hours(q.median_response_hours)} note="median time" />
            <Figure label="Booked ahead" value={q.avg_lead_time_days === null || q.avg_lead_time_days === undefined ? "Not known" : `${q.avg_lead_time_days} days`} note="average, enquiry to shoot date" />
          </ul>
          <div className="ana-grid">
            <Card title="Where they stand now" wide>
              <SegmentBar
                label="Enquiries by status"
                parts={q.pipeline.map((p) => ({ key: p.status, label: statusLabel(p.status), value: p.count, tone: PIPELINE_TONE[p.status] ?? 0 }))}
              />
            </Card>
            <Card title="By service">
              <BarList rows={rows(q.by_service, "No service chosen")} empty="No enquiries in this period." unit="enquiries" />
            </Card>
            <Card title="By budget">
              <BarList rows={rows(q.by_budget, "No budget given")} empty="No enquiries in this period." unit="enquiries" />
            </Card>
            <Card title="By place">
              <BarList rows={rows(q.by_location, "No place given")} empty="No enquiries in this period." unit="enquiries" />
            </Card>
            <Card title="By source">
              <BarList rows={q.by_source.map((r, i) => ({ key: `${r.label}-${i}`, label: sourceName(r.label), value: r.count }))} empty="No enquiries in this period." unit="enquiries" />
            </Card>
            <Card title="Accepted quotes by service">
              <BarList
                rows={q.accepted_value_by_service.map((r, i) => ({ key: `${r.label}-${i}`, label: r.label || "No service chosen", value: r.value, display: cedis(r.value), note: `${r.count} ${r.count === 1 ? "quote" : "quotes"}` }))}
                empty="No quotes were accepted in this period."
              />
            </Card>
            <Card title="Accepted quotes by source">
              <BarList
                rows={q.accepted_value_by_source.map((r, i) => ({ key: `${r.label}-${i}`, label: sourceName(r.label), value: r.value, display: cedis(r.value), note: `${r.count} ${r.count === 1 ? "quote" : "quotes"}` }))}
                empty="No quotes were accepted in this period."
              />
            </Card>
          </div>
        </>
      ) : null}
    </Section>
  );
}

function CustomersSection({ customers, period, canExport }: Pick<AnalyticsData, "customers"> & { period: Period; canExport: boolean }) {
  const c = customers;
  return (
    <Section
      id="customers"
      title="Customers"
      intro="Client accounts made in this period, and the reviews they sent."
      failed={!c}
      exportTo={canExport ? exportHref(period, "customers") : null}
    >
      {c ? (
        <ul className="ana-stats" aria-label="Customer numbers">
          <Figure label="New accounts" value={count(c.signups)} note={`${count(c.verified)} confirmed their email`} />
          <Figure label="Bookings made with an account" value={count(c.bookings_with_account)} />
          <Figure label="Clients who booked again" value={count(c.repeat_customers)} note="all time" />
          <Figure label="Reviews sent" value={count(c.reviews_submitted)} note={`${count(c.reviews_published)} published`} />
        </ul>
      ) : null}
    </Section>
  );
}

export default function AnalyticsPage({ loaderData }: Route.ComponentProps) {
  const { period, canExport } = loaderData;
  const navigation = useNavigation();
  const loading = navigation.state === "loading" && navigation.location.pathname === "/dashboard/analytics";

  return (
    <div className="ana grid gap-[clamp(16px,2vw,24px)]">
      <header className="dash-head">
        <div>
          <p className="site-kicker">Analytics</p>
          <h1 className="dash-title">How the website is doing</h1>
          <p className="dash-head-sub">
            {periodLabel(period)}
            {period.compare ? ", compared with the period before." : "."} Visits from the studio team are left out.
          </p>
        </div>
      </header>

      <div className="panel ana-filters">
        <nav aria-label="Period" className="ana-presets">
          <ul>
            {PRESETS.map((d) => (
              <li key={d}>
                <Link to={periodHref(period, { days: d })} className="pick ana-chip" aria-current={period.days === d ? "page" : undefined} preventScrollReset>
                  {d} days
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <Form method="get" className="ana-custom" aria-label="Choose dates" preventScrollReset>
          <div className="field">
            <label htmlFor="ana-from">From</label>
            <input id="ana-from" name="from" type="date" className="input" defaultValue={period.from} key={`f${period.from}`} max={period.to} required />
          </div>
          <div className="field">
            <label htmlFor="ana-to">To</label>
            <input id="ana-to" name="to" type="date" className="input" defaultValue={period.to} key={`t${period.to}`} required />
          </div>
          <div className="field">
            <label htmlFor="ana-device">Device</label>
            <select id="ana-device" name="device" className="input" defaultValue={period.device} key={`d${period.device}`}>
              <option value="">All devices</option>
              <option value="mobile">Phone</option>
              <option value="tablet">Tablet</option>
              <option value="desktop">Computer</option>
            </select>
          </div>
          <label className="ana-check">
            <input type="checkbox" name="compare" value="off" defaultChecked={!period.compare} key={`c${period.compare}`} />
            <span>Don't compare</span>
          </label>
          <button type="submit" className="btn btn-primary">
            Show
          </button>
        </Form>
      </div>

      <nav aria-label="Sections" className="ana-jump">
        <ul>
          {SECTIONS.map(([id, label]) => (
            <li key={id}>
              <a href={`#${id}`} className="pick ana-chip">
                {label}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <div className="ana-body" data-loading={loading || undefined} aria-busy={loading || undefined}>
        <InsightsSection insights={loaderData.insights} />
        <OverviewSection overview={loaderData.overview} realtime={loaderData.realtime} period={period} canExport={canExport} />
        <AcquisitionSection acquisition={loaderData.acquisition} period={period} canExport={canExport} />
        <ContentSection content={loaderData.content} period={period} canExport={canExport} />
        <FunnelSection funnel={loaderData.funnel} period={period} canExport={canExport} />
        <EngagementSection engagement={loaderData.engagement} period={period} canExport={canExport} />
        <EnquiriesSection enquiries={loaderData.enquiries} period={period} canExport={canExport} />
        <CustomersSection customers={loaderData.customers} period={period} canExport={canExport} />
      </div>
    </div>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return <DashboardError error={error} />;
}

