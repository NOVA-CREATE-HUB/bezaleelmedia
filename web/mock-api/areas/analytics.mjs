// Mock endpoints for the analytics screen (/dashboard/analytics). Shapes
// follow the backend (apps/analytics/views.py and queries.py): every staff
// role reads, only Publishers and Administrators export. The numbers are
// made up but steady: each day's figure comes from its date, so the same
// period always shows the same numbers. A studio in Accra, mostly found on
// Instagram, WhatsApp and Google.
// Return false when the request isn't one of this area's.

const DAY = 86_400_000;
const FORBIDDEN = { detail: "Your role doesn't allow this action." };

/** A steady number between 0 and 1 for a string. */
function noise(seed) {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return ((h >>> 0) % 10_000) / 10_000;
}

const iso = (t) => new Date(t).toISOString().slice(0, 10);

function range(url) {
  const today = Date.parse(`${iso(Date.now())}T00:00:00Z`);
  const toRaw = Date.parse(`${url.searchParams.get("to") ?? ""}T00:00:00Z`);
  const to = Number.isNaN(toRaw) ? today : toRaw;
  const fromRaw = Date.parse(`${url.searchParams.get("from") ?? ""}T00:00:00Z`);
  const from = Number.isNaN(fromRaw) ? to - 29 * DAY : fromRaw;
  const days = Math.max(1, Math.round((to - from) / DAY) + 1);
  return { from, to, days, compare: url.searchParams.get("compare") !== "false", device: url.searchParams.get("device") ?? "" };
}

function day(t, device) {
  const date = iso(t);
  const weekday = new Date(t).getUTCDay();
  const weekend = weekday === 0 || weekday === 6 ? 1.25 : 1;
  const share = device === "mobile" ? 0.68 : device === "desktop" ? 0.26 : device === "tablet" ? 0.06 : 1;
  const visitors = Math.round((38 + noise(date) * 46) * weekend * share);
  return {
    date,
    visitors,
    page_views: Math.round(visitors * (2.6 + noise(`${date}v`) * 1.2)),
    enquiries: noise(`${date}e`) > 0.62 ? 1 + Math.floor(noise(`${date}n`) * 2 * share) : 0,
  };
}

function series(r) {
  return Array.from({ length: r.days }, (_, i) => day(r.from + i * DAY, r.device));
}

function totals(rows, seed) {
  const visitors = rows.reduce((s, d) => s + d.visitors, 0);
  const sessions = Math.round(visitors * 1.18);
  const enquiries = rows.reduce((s, d) => s + d.enquiries, 0);
  return {
    visitors,
    sessions,
    page_views: rows.reduce((s, d) => s + d.page_views, 0),
    avg_engaged_seconds: 70 + Math.round(noise(`${seed}t`) * 40),
    bounce_rate: Math.round((34 + noise(`${seed}b`) * 12) * 10) / 10,
    enquiries,
    conversion_rate: sessions ? Math.round((enquiries / sessions) * 1000) / 10 : 0,
  };
}

const change = (now, before) => (before ? Math.round(((now - before) / before) * 1000) / 10 : null);

function overview(r) {
  const rows = series(r);
  const now = totals(rows, iso(r.from));
  const prevRange = { ...r, from: r.from - r.days * DAY };
  // The period before was a little quieter, so the comparison has something to say.
  const before = totals(series(prevRange).map((d) => ({ ...d, visitors: Math.round(d.visitors * 0.82) })), iso(prevRange.from));
  return {
    metrics: Object.keys(now).map((key) => ({
      key,
      value: now[key],
      previous: r.compare ? before[key] : null,
      change: r.compare ? change(now[key], before[key]) : null,
    })),
    series: rows,
    on_site_now: 4,
  };
}

const scale = (r) => r.days / 30;
const n = (r, base) => Math.max(0, Math.round(base * scale(r)));

function breakdownRows(r, list) {
  return list.map(([name, sessions, enquiries, bookings]) => ({
    name,
    sessions: n(r, sessions),
    visitors: n(r, sessions * 0.86),
    enquiries: n(r, enquiries),
    bookings: n(r, bookings),
    conversion_rate: Math.round((enquiries / sessions) * 1000) / 10,
  }));
}

function acquisition(r) {
  return {
    channels: breakdownRows(r, [
      ["social", 1120, 14, 5],
      ["search", 640, 9, 4],
      ["direct", 410, 6, 2],
      ["referral", 150, 2, 1],
      ["email", 60, 1, 0],
    ]),
    sources: breakdownRows(r, [
      ["instagram", 760, 9, 3],
      ["google", 600, 8, 4],
      ["direct", 410, 6, 2],
      ["whatsapp", 260, 4, 2],
      ["tiktok", 70, 1, 0],
      ["youtube", 50, 0, 0],
      ["linkedin", 30, 1, 0],
    ]),
    devices: breakdownRows(r, [
      ["mobile", 1620, 21, 8],
      ["desktop", 640, 10, 4],
      ["tablet", 120, 1, 0],
    ]),
    countries: breakdownRows(r, [
      ["GH", 1980, 28, 11],
      ["NG", 160, 2, 1],
      ["GB", 120, 1, 0],
      ["US", 90, 1, 0],
      ["CI", 30, 0, 0],
    ]),
    campaigns: [
      { name: "december-weddings", sessions: n(r, 220), conversion_rate: 3.2 },
      { name: "corporate-launch-reel", sessions: n(r, 95), conversion_rate: 2.1 },
    ],
    landing_pages: [
      { path: "/", sessions: n(r, 940), converted: n(r, 9) },
      { path: "/portfolio/kente-and-gold-wedding", sessions: n(r, 410), converted: n(r, 6) },
      { path: "/services/wedding-films", sessions: n(r, 300), converted: n(r, 7) },
      { path: "/showreel", sessions: n(r, 190), converted: n(r, 1) },
      { path: "/book", sessions: n(r, 140), converted: n(r, 5) },
    ],
  };
}

function item(r, type, id, title, views, impressions, clicks, enquiries) {
  return {
    type,
    id,
    title,
    views: n(r, views),
    impressions: n(r, impressions),
    clicks: n(r, clicks),
    click_through_rate: impressions ? Math.round((clicks / impressions) * 1000) / 10 : 0,
    avg_session_engaged_seconds: 60 + ((id * 37) % 90),
    video_completion_rate: 40 + ((id * 13) % 40),
    enquiry_sessions: n(r, enquiries),
  };
}

function content(r) {
  const items = [
    item(r, "project", 1, "Kente and Gold: Akosua and Kwame's wedding", 620, 1800, 210, 6),
    item(r, "service", 2, "Wedding films", 480, 900, 140, 7),
    item(r, "project", 3, "MTN Ghana product launch", 350, 1500, 95, 2),
    item(r, "service", 1, "Corporate video", 300, 880, 60, 3),
    item(r, "project", 5, "Chale Wote street festival documentary", 260, 1300, 40, 0),
    item(r, "page", 1, "About the studio", 190, 0, 0, 1),
    item(r, "service", 4, "Live streaming", 120, 760, 18, 1),
  ];
  return {
    items,
    content_that_converts: items.filter((i) => i.enquiry_sessions).sort((a, b) => b.enquiry_sessions - a.enquiry_sessions).slice(0, 5),
    scroll_depth: [
      { percent: 25, count: n(r, 1900) },
      { percent: 50, count: n(r, 1300) },
      { percent: 75, count: n(r, 820) },
      { percent: 100, count: n(r, 410) },
    ],
  };
}

function funnel(r) {
  const viewed = n(r, 320);
  const started = n(r, 150);
  const submitted = n(r, 32);
  const drop = (a, b) => (a ? Math.round(((a - b) / a) * 1000) / 10 : 0);
  return {
    form: "booking",
    steps: [
      { step: "viewed", sessions: viewed, drop_off_rate: 0 },
      { step: "started", sessions: started, drop_off_rate: drop(viewed, started) },
      { step: "submitted", sessions: submitted, drop_off_rate: drop(started, submitted) },
    ],
    fields: [
      { field: "service", sessions: n(r, 150) },
      { field: "preferred_date", sessions: n(r, 118) },
      { field: "budget", sessions: n(r, 84) },
      { field: "name", sessions: n(r, 60) },
      { field: "phone", sessions: n(r, 41) },
    ],
    errors: [
      { field: "phone", rule: "invalid", count: n(r, 22) },
      { field: "preferred_date", rule: "in_past", count: n(r, 7) },
    ],
    abandoned_at: [
      { field: "budget", count: n(r, 48) },
      { field: "phone", count: n(r, 21) },
      { field: "message", count: n(r, 12) },
    ],
  };
}

function engagement(r) {
  const row = (name, count, sessions) => ({ name, count: n(r, count), sessions: n(r, sessions) });
  return {
    cta_clicks: [
      { ...row("Book a project", 260, 210), click_rate: 7.4 },
      { ...row("WhatsApp us", 180, 150), click_rate: 5.3 },
      { ...row("See our work", 140, 120), click_rate: 4.2 },
    ],
    outbound_clicks: [row("instagram", 90, 80), row("youtube", 40, 36), row("whatsapp", 30, 28)],
    filters_used: [
      { filter: "service", choice: "weddings", count: n(r, 120) },
      { filter: "service", choice: "corporate", count: n(r, 64) },
      { filter: "medium", choice: "video", count: n(r, 40) },
    ],
    shares: [row("whatsapp", 46, 40), row("facebook", 12, 11), row("x", 5, 5)],
    downloads: [],
    video: { plays: n(r, 520), completes: n(r, 210) },
    gallery: { opens: n(r, 300), images_viewed: n(r, 2100) },
  };
}

function enquiries(r) {
  const c = (base) => n(r, base);
  const pipeline = [
    { status: "new", count: c(6) },
    { status: "in_progress", count: c(5) },
    { status: "quoted", count: c(4) },
    { status: "booked", count: c(7) },
    { status: "completed", count: c(3) },
    { status: "closed", count: c(4) },
  ];
  const total = pipeline.reduce((s, p) => s + p.count, 0);
  return {
    total,
    by_kind: [{ label: "booking", count: c(23) }, { label: "contact", count: c(6) }],
    by_service: [
      { label: "Wedding films", count: c(12) },
      { label: "Corporate video", count: c(7) },
      { label: "Photography", count: c(5) },
      { label: "Live streaming", count: c(3) },
      { label: null, count: c(2) },
    ],
    by_budget: [
      { label: "GH₵ 10,000 to GH₵ 25,000", count: c(11) },
      { label: "GH₵ 5,000 to GH₵ 10,000", count: c(8) },
      { label: "Over GH₵ 25,000", count: c(5) },
      { label: "Under GH₵ 5,000", count: c(3) },
    ],
    by_location: [
      { label: "Accra", count: c(17) },
      { label: "Kumasi", count: c(5) },
      { label: "Takoradi", count: c(3) },
      { label: "Cape Coast", count: c(2) },
    ],
    by_source: [
      { label: "instagram", count: c(11) },
      { label: "google", count: c(8) },
      { label: "whatsapp", count: c(5) },
      { label: "direct", count: c(5) },
    ],
    pipeline,
    quote_rate: 48.3,
    booking_rate: 34.5,
    avg_lead_time_days: 41,
    median_response_hours: 3.5,
    quotes: { sent: c(14), accepted: c(9), win_rate: 64.3, accepted_value: `${c(186500)}.00` },
    accepted_value_by_service: [
      { label: "Wedding films", value: `${c(112000)}.00`, count: c(5) },
      { label: "Corporate video", value: `${c(56000)}.00`, count: c(3) },
      { label: "Photography", value: `${c(18500)}.00`, count: c(1) },
    ],
    accepted_value_by_source: [
      { label: "instagram", value: `${c(94000)}.00`, count: c(4) },
      { label: "google", value: `${c(70500)}.00`, count: c(3) },
      { label: "whatsapp", value: `${c(22000)}.00`, count: c(2) },
    ],
  };
}

function customers(r) {
  return {
    signups: n(r, 18),
    verified: n(r, 14),
    repeat_customers: 6,
    bookings_with_account: n(r, 11),
    reviews_submitted: n(r, 4),
    reviews_published: n(r, 3),
  };
}

function insights(r) {
  const o = overview(r);
  const visitors = o.metrics.find((m) => m.key === "visitors");
  const cards = [
    {
      id: "funnel_leak",
      severity: "critical",
      title: "Most people stop at the budget question",
      message: "Of the visits that started the booking form, a third left at the budget question.",
      action: "Add a line under the budget question saying a rough figure is fine.",
      metric: 32.0,
    },
    {
      id: "mobile_gap",
      severity: "warning",
      title: "Phones enquire half as often",
      message: "Two in three visits are on a phone, but phone visits enquire at half the rate of computers.",
      action: "Try the booking form on a phone and shorten anything that is slow to fill in.",
      metric: -48.0,
    },
    {
      id: "feature_candidate",
      severity: "info",
      title: "Wedding films brings the most enquiries",
      message: "Seven enquiries came after a visit to the Wedding films page.",
      action: "Put it on the homepage, near the top.",
      metric: null,
    },
  ];
  if (visitors?.change && visitors.change > 0) {
    cards.splice(2, 0, {
      id: "traffic_change",
      severity: "good",
      title: `Visitors up ${Math.round(visitors.change)}%`,
      message: `${visitors.value} visitors this period against ${visitors.previous} the period before.`,
      action: "See which channels changed under Where visitors come from.",
      metric: visitors.change,
    });
  }
  return { cards };
}

function realtime() {
  return {
    visitors: 4,
    page_views: 9,
    top_pages: [
      { path: "/portfolio/kente-and-gold-wedding", views: 4 },
      { path: "/", views: 3 },
      { path: "/book", views: 2 },
    ],
    recent: [],
  };
}

const VIEWS = { overview, acquisition, content, funnel, engagement, enquiries, customers, insights };

/** The backend's CSV: a title line, then each list of rows under its name. */
function csv(name, r, body) {
  const lines = [[`Bezaleel analytics: ${name}`, `${iso(r.from)} to ${iso(r.to)}`]];
  const add = (section, rows) => {
    lines.push([], [section]);
    const keys = [...new Set(rows.flatMap((row) => Object.keys(row)))];
    lines.push(keys);
    for (const row of rows) lines.push(keys.map((k) => (typeof row[k] === "object" ? "" : (row[k] ?? ""))));
  };
  for (const [key, value] of Object.entries(body)) {
    if (Array.isArray(value) && value.length) add(key, value);
    else if (value && typeof value === "object" && !Array.isArray(value)) add(key, [value]);
  }
  return "﻿" + lines.map((l) => l.map((c) => `"${String(c).replaceAll('"', '""')}"`).join(",")).join("\r\n");
}

export default async function analytics(ctx) {
  const { req, res, path, url, user, send } = ctx;
  const match = /^\/dashboard\/analytics\/([a-z]+)\/$/.exec(path);
  if (!match) return false;
  if (!user) return send(res, 401, { detail: "Given token not valid for any token type" });
  if (user.role === "customer") return send(res, 403, { detail: "This area is for Bezaleel staff only." });
  if (req.method !== "GET") return send(res, 405, { detail: "Method not allowed." });

  const name = match[1];
  const r = range(url);
  if (name === "realtime") return send(res, 200, realtime());
  if (name === "export") {
    if (!user.permissions.can_export_analytics) return send(res, 403, FORBIDDEN);
    const view = url.searchParams.get("view") ?? "";
    if (!VIEWS[view] || view === "insights") return send(res, 400, { view: ["Choose one of: overview, acquisition, content, funnel, engagement, enquiries, customers."] });
    res.writeHead(200, {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="bezaleel-${view}-${iso(r.from)}-${iso(r.to)}.csv"`,
    });
    res.end(csv(view, r, VIEWS[view](r)));
    return true;
  }
  // A broken view, so the e2e suite can check one failing section leaves the rest standing.
  if (name === "funnel" && r.device === "tablet") return send(res, 500, { detail: "Server Error (500)" });
  const view = VIEWS[name];
  if (!view) return send(res, 404, { detail: "Not found." });
  return send(res, 200, { from: iso(r.from), to: iso(r.to), includes_demo: false, ...view(r) });
}
