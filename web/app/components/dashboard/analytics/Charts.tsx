import { useId, useState, type KeyboardEvent, type ReactNode } from "react";

import { axisNumber, count, longDay, niceTicks, share, shortDay } from "~/lib/dashboard/analytics";

/*
 * The analytics charts, in plain HTML and CSS (no chart library): one deep
 * green series, thin marks with a rounded data end, hairline grid, values
 * printed where they are read, and a table twin for every chart. Styles:
 * styles/dash-analytics.css.
 */

export type DayPoint = { date: string; visitors: number; page_views: number; enquiries: number };

/**
 * Visitors per day as columns. Hover, tap or the arrow keys pick a day; its
 * visitors, page views and enquiries show above the chart. The same numbers
 * are in the table under it.
 */
export function DailyChart({ series }: { series: DayPoint[] }) {
  const id = useId();
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(0, ...series.map((d) => d.visitors));
  const ticks = niceTicks(max);
  const top = ticks[ticks.length - 1];
  const total = series.reduce((sum, d) => sum + d.visitors, 0);
  const busiest = series.reduce((best, d, i) => (d.visitors > series[best].visitors ? i : best), 0);
  const shown = active ?? busiest;
  const day = series[shown];
  const labels = series.length > 1 ? [0, Math.floor((series.length - 1) / 2), series.length - 1] : [0];

  const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (event.key === "Home") setActive(0);
    else if (event.key === "End") setActive(series.length - 1);
    else if (step) setActive(Math.max(0, Math.min(series.length - 1, (active ?? busiest) + step)));
    else return;
    event.preventDefault();
  };

  if (!series.length || total === 0) {
    return <p className="ana-empty">No visits in this period yet. Days with visits will show here.</p>;
  }

  return (
    <figure className="ana-daily">
      <figcaption className="ana-readout" aria-live="polite">
        <span className="ana-readout-day">{active === null ? `Busiest day, ${longDay(day.date)}` : longDay(day.date)}</span>
        <span>
          <strong>{count(day.visitors)}</strong> visitors
        </span>
        <span>{count(day.page_views)} page views</span>
        <span>
          {count(day.enquiries)} {day.enquiries === 1 ? "enquiry" : "enquiries"}
        </span>
      </figcaption>
      <div className="ana-plot">
        <div className="ana-yaxis" aria-hidden="true">
          {[...ticks].reverse().map((t) => (
            <span key={t}>{axisNumber(t, top)}</span>
          ))}
        </div>
        <div
          className="ana-cols"
          data-dense={series.length > 45 || undefined}
          role="group"
          tabIndex={0}
          aria-label={`Visitors each day, ${count(total)} in all. Use the arrow keys to read each day.`}
          aria-describedby={`${id}-table`}
          onKeyDown={onKey}
          onMouseLeave={() => setActive(null)}
          onBlur={() => setActive(null)}
        >
          {ticks.map((t) => (
            <span key={t} className="ana-gridline" style={{ bottom: `${share(t, top)}%` }} aria-hidden="true" />
          ))}
          {series.map((d, i) => (
            <span
              key={d.date}
              className="ana-col"
              data-active={i === active || undefined}
              data-dim={active !== null && i !== active ? true : undefined}
              onMouseEnter={() => setActive(i)}
              onClick={() => setActive(i)}
              aria-hidden="true"
            >
              <span className="ana-col-bar" style={{ height: `${share(d.visitors, top)}%` }} />
            </span>
          ))}
        </div>
        <div className="ana-xaxis" aria-hidden="true">
          {labels.map((i) => (
            <span key={i}>{shortDay(series[i].date)}</span>
          ))}
        </div>
      </div>
      <TableView id={`${id}-table`} summary="Show the days as a table">
        <table className="ana-table">
          <thead>
            <tr>
              <th scope="col">Day</th>
              <th scope="col">Visitors</th>
              <th scope="col">Page views</th>
              <th scope="col">Enquiries</th>
            </tr>
          </thead>
          <tbody>
            {series.map((d) => (
              <tr key={d.date}>
                <th scope="row">{longDay(d.date)}</th>
                <td>{count(d.visitors)}</td>
                <td>{count(d.page_views)}</td>
                <td>{count(d.enquiries)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableView>
    </figure>
  );
}

export function TableView({ id, summary, children }: { id?: string; summary: string; children: ReactNode }) {
  return (
    <details className="ana-tableview" id={id}>
      <summary>{summary}</summary>
      <div className="ana-table-wrap" role="region" tabIndex={0} aria-label={summary.replace(/^Show /, "")}>
        {children}
      </div>
    </details>
  );
}

export type BarRow = { key: string; label: string; value: number; display?: string; note?: string };

/**
 * Ranked horizontal bars: the name and the number on one line, a thin bar
 * under them sized against the largest. The numbers are printed, so the list
 * is its own table view.
 */
export function BarList({ rows, empty, unit }: { rows: BarRow[]; empty: string; unit?: string }) {
  const max = Math.max(0, ...rows.map((r) => r.value));
  if (!rows.length || max === 0) return <p className="ana-empty">{empty}</p>;
  return (
    <ol className="ana-bars">
      {rows.map((r) => (
        <li key={r.key}>
          <span className="ana-bar-name">
            {r.label}
            {r.note ? <span className="ana-bar-note"> {r.note}</span> : null}
          </span>
          <span className="ana-bar-value">
            {r.display ?? count(r.value)}
            {unit ? <span className="sr-only"> {unit}</span> : null}
          </span>
          <span className="ana-bar" aria-hidden="true">
            <span style={{ width: `${Math.max(share(r.value, max), r.value > 0 ? 1.5 : 0)}%` }} />
          </span>
        </li>
      ))}
    </ol>
  );
}

export type FunnelStep = { key: string; label: string; sessions: number; dropOff: number | null };

/** The booking form's steps: each bar against the first step, the loss between steps beside it. */
export function FunnelChart({ steps }: { steps: FunnelStep[] }) {
  const first = steps[0]?.sessions ?? 0;
  if (!first) return <p className="ana-empty">Nobody opened the booking form in this period.</p>;
  return (
    <ol className="ana-funnel">
      {steps.map((s, i) => (
        <li key={s.key}>
          <div className="ana-funnel-head">
            <span className="ana-funnel-step">
              <span className="ana-funnel-num" aria-hidden="true">
                {i + 1}
              </span>
              {s.label}
            </span>
            <span className="ana-bar-value">
              {count(s.sessions)} <span className="ana-unit">visits</span>
            </span>
          </div>
          <span className="ana-bar ana-bar-thick" aria-hidden="true">
            <span style={{ width: `${Math.max(share(s.sessions, first), s.sessions ? 1.5 : 0)}%` }} />
          </span>
          {i > 0 && s.dropOff !== null ? (
            <p className="ana-funnel-drop">
              {s.dropOff > 0 ? `${s.dropOff}% stopped before this step` : "Nobody stopped before this step"}
              {i === steps.length - 1 && first ? `. ${Math.round((s.sessions / first) * 1000) / 10}% of those who opened the form sent it.` : ""}
            </p>
          ) : null}
        </li>
      ))}
    </ol>
  );
}

/**
 * One whole split into parts (the enquiry pipeline): a thin segmented bar
 * and a legend in the same order that carries each part's count.
 */
export function SegmentBar({ parts, label }: { parts: { key: string; label: string; value: number; tone: number }[]; label: string }) {
  const total = parts.reduce((s, p) => s + p.value, 0);
  if (!total) return <p className="ana-empty">No enquiries in this period.</p>;
  const shown = parts.filter((p) => p.value > 0);
  return (
    <div className="ana-segments-wrap">
      <div className="ana-segments" role="img" aria-label={`${label}: ${shown.map((p) => `${p.label} ${p.value}`).join(", ")}`}>
        {shown.map((p) => (
          <span key={p.key} data-tone={p.tone} style={{ flexGrow: p.value }} title={`${p.label}: ${p.value}`} />
        ))}
      </div>
      <ul className="ana-legend">
        {parts.map((p) => (
          <li key={p.key}>
            <span className="ana-swatch" data-tone={p.tone} aria-hidden="true" />
            {p.label} <span className="ana-legend-num">{p.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
