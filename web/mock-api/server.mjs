// A stand-in for the Django API while the backend is being built, and the
// fixed data the e2e suite runs against. It serves the JSON files in
// ./fixtures in the shapes agreed with the backend (public-api.md), and the
// sign-in endpoints from dashboard-api.md §2.
// No dependencies: `node mock-api/server.mjs`. Port: MOCK_API_PORT (4010).
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { livePosts } from "./areas/content.mjs";
import { AREAS, PUBLIC_AREAS } from "./areas/index.mjs";

const PORT = Number(process.env.MOCK_API_PORT ?? 4010);
const FIXTURES = join(dirname(fileURLToPath(import.meta.url)), "fixtures");


/*
 * Test-mode logins, as the backend's create_e2e_users makes them (testing.md),
 * plus the customer from the portal plan (M5C.11). One password for all.
 */
const PASSWORD = process.env.E2E_PASSWORD ?? "Bezaleel-e2e-2026!";
const NONE = {
  can_publish: false,
  can_delete: false,
  can_export: false,
  can_edit_home: false,
  can_manage_settings: false,
  can_manage_menus: false,
  can_manage_users: false,
  can_manage_customers: false,
  can_view_activity: false,
  can_export_analytics: false,
};
const PUBLISHER = {
  ...NONE,
  can_publish: true,
  can_delete: true,
  can_export: true,
  can_edit_home: true,
  can_manage_menus: true,
  can_manage_customers: true,
  can_export_analytics: true,
};
const ADMINISTRATOR = { ...PUBLISHER, can_manage_settings: true, can_manage_users: true, can_view_activity: true };
const USERS = [
  { id: 1, name: "Ama Mensah", email: "customer@e2e.test", role: "customer", permissions: NONE },
  { id: 2, name: "Kojo Asante", email: "editor@e2e.test", role: "editor", permissions: NONE },
  { id: 3, name: "Efua Owusu", email: "publisher@e2e.test", role: "publisher", permissions: PUBLISHER },
  { id: 4, name: "Yaw Boateng", email: "admin@e2e.test", role: "administrator", permissions: ADMINISTRATOR },
  // Mock-only Editors for the rarer paths: the first access token is already
  // out of date (the refresh works), or the whole session has run out.
  { id: 5, name: "Abena Darko", email: "stale@e2e.test", role: "editor", permissions: NONE },
  { id: 6, name: "Kwesi Appiah", email: "gone@e2e.test", role: "editor", permissions: NONE },
];

/* Mock-only sign-ins that answer like a busy or broken server. */
const THROTTLED = "throttled@e2e.test";
const BROKEN = "down@e2e.test";

/** Not real JWTs: an opaque token that names the user. Enough for a stand-in. */
let issued = 0;
/** Unique per sign-in (a counter as well as the time), so tests signing in at the same moment don't share mock state. */
const token = (kind, user) => `mock.${kind}.${user.id}.${Date.now().toString(36)}${(issued += 1).toString(36)}`;
/** The first token for stale@ and gone@ is already out of date. */
const firstAccess = (user) => token(user.id >= 5 ? "expired" : "access", user);
const userFromToken = (value, kind) => {
  const [, k, id] = String(value ?? "").split(".");
  return k === kind ? USERS.find((u) => String(u.id) === id) : undefined;
};

const send = (res, status, body) => {
  res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  res.end(body === undefined ? "" : JSON.stringify(body));
};

async function readJson(req) {
  let raw = "";
  for await (const chunk of req) raw += chunk;
  try {
    return JSON.parse(raw || "{}");
  } catch {
    return {};
  }
}

async function auth(req, res, path) {
  // Like the real backend: the staff login refuses client accounts with a
  // 403, and clients sign in at the portal's own login.
  const isLogin = path === "/dashboard/auth/login/" || path === "/account/auth/login/";
  if (req.method === "POST" && isLogin) {
    const { email, password } = await readJson(req);
    const address = String(email ?? "").trim().toLowerCase();
    if (address === THROTTLED) {
      return send(res, 429, { detail: "Too many requests. Please try again in a few minutes." });
    }
    if (address === BROKEN) return send(res, 500, { detail: "Server Error (500)" });
    const user = USERS.find((u) => u.email === address);
    if (!user || password !== PASSWORD) {
      return send(res, 400, { non_field_errors: ["Email or password is incorrect."] });
    }
    const staffDoor = path.startsWith("/dashboard/");
    if (staffDoor !== (user.role !== "customer")) {
      return send(res, 403, {
        detail: staffDoor
          ? "This account doesn't have dashboard access. Customers sign in on the website."
          : "Staff sign in to the dashboard.",
      });
    }
    return send(res, 200, { access: firstAccess(user), refresh: token("refresh", user), user });
  }
  if (req.method === "POST" && path === "/dashboard/auth/refresh/") {
    const user = userFromToken((await readJson(req)).refresh, "refresh");
    if (!user || user.email === "gone@e2e.test") return send(res, 401, { detail: "Token is invalid or expired" });
    return send(res, 200, { access: token("access", user), refresh: token("refresh", user) });
  }
  if (req.method === "POST" && path === "/dashboard/auth/logout/") {
    return send(res, 204);
  }
  const user = userFromToken((req.headers.authorization ?? "").replace(/^Bearer\s+/i, ""), "access");
  // The screen areas (areas/*.mjs) answer first and check roles themselves;
  // the portal's area is the one that serves customers.
  const url = new URL(req.url ?? "/", "http://mock");
  const ctx = { req, res, path, url, user, send, readJson, USERS, PASSWORD, token, userFromToken };
  for (const area of AREAS) {
    if ((await area(ctx)) !== false) return true;
  }
  // Everything below needs a signed-in member of staff.
  if (!user) return send(res, 401, { detail: "Given token not valid for any token type" });
  if (user.role === "customer") return send(res, 403, { detail: "This area is for Bezaleel staff only." });

  if (req.method === "GET" && path === "/dashboard/me/") return send(res, 200, user);

  if (req.method === "POST" && path === "/dashboard/me/password/") {
    const { current_password: current, new_password: next } = await readJson(req);
    if (current !== PASSWORD) return send(res, 400, { current_password: ["Your current password is incorrect."] });
    const problems = [];
    if (String(next ?? "").length < 8) problems.push("This password is too short. It must contain at least 8 characters.");
    if (/^\d+$/.test(String(next ?? ""))) problems.push("This password is entirely numeric.");
    if (problems.length) return send(res, 400, { new_password: problems });
    // Accepted, but the password stays the same: tests run in parallel.
    return send(res, 204);
  }

  const list = /^\/dashboard\/(projects|services|pages|testimonials)\/$/.exec(path);
  if (req.method === "GET" && list) {
    const url = new URL(req.url ?? "/", "http://mock");
    const status = url.searchParams.get("status");
    const size = Number(url.searchParams.get("page_size") ?? 25);
    const rows = CONTENT[list[1]]
      .filter((row) => !status || row.status === status)
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
    return send(res, 200, { count: rows.length, next: null, previous: null, results: rows.slice(0, size) });
  }

  if (req.method === "GET" && path === "/dashboard/media/") {
    const missing = new URL(req.url ?? "/", "http://mock").searchParams.get("missing_alt") === "true";
    return send(res, 200, { count: missing ? 2 : 14, next: null, previous: null, results: [] });
  }

  if (path.startsWith("/dashboard/enquiries/")) return enquiries(req, res, path, user);

  if (req.method === "GET" && path === "/dashboard/settings/") {
    if (!user.permissions.can_manage_settings) return send(res, 403, { detail: "Your role doesn't allow this action." });
    return send(res, 200, SETTINGS);
  }
  return false;
}

/* What the dashboard lists show (dashboard-api.md §4 shapes, trimmed). */
const row = (id, title, status, updated_at, updated_by_name) => ({ id, title, status, updated_at, updated_by_name });
const CONTENT = {
  projects: [
    row(1, "Asante Wedding Film, Kumasi", "draft", "2026-12-20T16:40:00Z", "Kojo Asante"),
    row(2, "Accra Fashion Week Livestream", "in_review", "2026-12-21T09:15:00Z", "Kojo Asante"),
    row(3, "Volta River Documentary", "published", "2026-12-12T11:00:00Z", "Efua Owusu"),
    row(4, "MTN Brand Campaign Stills", "published", "2026-12-05T14:20:00Z", "Efua Owusu"),
  ],
  services: [
    row(1, "Videography and Cinematography", "published", "2026-11-28T10:00:00Z", "Yaw Boateng"),
    row(2, "Live Streaming", "in_review", "2026-12-19T13:05:00Z", "Kojo Asante"),
  ],
  pages: [row(1, "About Bezaleel", "draft", "2026-12-18T08:30:00Z", "Kojo Asante")],
  testimonials: [
    { id: 1, quote: "They told our story beautifully.", author_name: "Nana Ama Serwaa", status: "in_review", updated_at: "2026-12-17T15:45:00Z", updated_by_name: "Kojo Asante" },
  ],
};

const SETTINGS = {
  id: 1,
  site_name: "Bezaleel Media Production",
  tagline: "Stories made with a craftsman's hand.",
  contact_email: "hello@bezaleel.example",
  contact_phone: "+233 24 000 0000",
  whatsapp_number: "",
  address: "East Legon, Accra",
  map_url: "",
};
/*
 * Public content. A path maps to a fixture file by name: /services/ is
 * services.json, /services/weddings/ is services/weddings.json, and
 * /pages/?path=/about/ is pages/about.json. Lists that the API paginates
 * (projects, posts) are stored as plain arrays and paginated here, and
 * projects filter by ?service= and ?medium= like the real API.
 *
 * Photos: any string "@photo:NAME" in a fixture becomes the image object
 * stored under NAME in fixtures/_photos.json (null if there is none yet;
 * inside a list it is dropped), so fixtures never repeat image objects.
 * "@video:NAME" works the same way from fixtures/_videos.json.
 */
const PAGE_SIZE = 9;
const PAGINATED = new Set(["projects", "posts"]);
const MEDIUMS = new Set(["photo", "video", "mixed"]);

async function readFixture(name) {
  try {
    return JSON.parse(await readFile(join(FIXTURES, name), "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return undefined;
    throw error;
  }
}

function withPhotos(value, media) {
  if (typeof value === "string" && value.startsWith("@photo:")) return media.photos[value.slice(7)] ?? null;
  if (typeof value === "string" && value.startsWith("@video:")) return media.videos[value.slice(7)] ?? null;
  if (Array.isArray(value)) {
    return value
      .map((v) => withPhotos(v, media))
      .filter((v, i) => !(v === null && typeof value[i] === "string"))
      // A video block whose clip isn't in the library yet is left out.
      .filter((v) => !(v && typeof v === "object" && v.type === "video" && v.value === null));
  }
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, withPhotos(v, media)]));
  }
  return value;
}

function fixtureName(path, params) {
  if (path === "/pages/") {
    const page = (params.get("path") ?? "").replace(/^\/+|\/+$/g, "");
    return page ? `pages/${page}.json` : undefined;
  }
  const parts = path.split("/").filter(Boolean);
  if (!parts.length || parts.some((p) => !/^[a-z0-9-]+$/.test(p))) return undefined;
  return `${parts.join("/")}.json`;
}

function paginate(items, params, path) {
  const page = Math.max(1, Number(params.get("page")) || 1);
  const size = Math.min(50, Math.max(1, Number(params.get("page_size")) || PAGE_SIZE));
  const start = (page - 1) * size;
  const link = (n) => {
    const q = new URLSearchParams(params);
    q.set("page", String(n));
    return `http://localhost:${PORT}/api/v1${path}?${q}`;
  };
  return {
    count: items.length,
    next: start + size < items.length ? link(page + 1) : null,
    previous: page > 1 ? link(page - 1) : null,
    results: items.slice(start, start + size),
  };
}

const ENQUIRY_MESSAGES = {
  service: "Please choose the service you're interested in.",
  budget: "Please choose a budget range.",
  date: "Preferred date can't be in the past.",
  phone: "Enter a Ghana phone number like 0241234567 or +233241234567.",
  description: "Tell us a bit more about the project (at least 20 characters).",
  consent: "Please agree so we can contact you about your enquiry.",
};
let enquiryCount = 41;

async function postEnquiry(req, res) {
  const body = await readJson(req);
  const kind = body.kind === "contact" ? "contact" : "booking";
  if (body.website) return send(res, 201, { reference: "BZL-2026-0000" });
  const options = (await readFixture("enquiries/options.json")) ?? { services: [], budget_ranges: [] };
  const errors = {};
  const name = String(body.name ?? "").trim();
  const email = String(body.email ?? "").trim();
  if (!name) errors.name = ["Please tell us your name."];
  else if (name.length > 120) errors.name = ["Ensure this field has no more than 120 characters."];
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) errors.email = ["Enter a valid email address."];
  const phone = String(body.phone ?? "").replace(/[\s-]/g, "");
  if (phone && !/^(0\d{9}|\+233\d{9})$/.test(phone)) errors.phone = [ENQUIRY_MESSAGES.phone];
  if (kind === "booking") {
    if (!options.services.some((s) => s.slug === body.service)) errors.service = [ENQUIRY_MESSAGES.service];
    if (!options.budget_ranges.some((b) => b.id === Number(body.budget))) errors.budget = [ENQUIRY_MESSAGES.budget];
  }
  if (body.preferred_date) {
    const today = new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Accra" });
    if (String(body.preferred_date) < today) errors.preferred_date = [ENQUIRY_MESSAGES.date];
  }
  if (String(body.location ?? "").length > 200) errors.location = ["Ensure this field has no more than 200 characters."];
  const description = String(body.description ?? "").trim();
  if (description.length < 20 || description.length > 3000) errors.description = [ENQUIRY_MESSAGES.description];
  if (body.consent !== true) errors.consent = [ENQUIRY_MESSAGES.consent];
  if (Object.keys(errors).length) return send(res, 400, errors);
  enquiryCount += 1;
  return send(res, 201, { reference: `BZL-2026-${String(enquiryCount).padStart(4, "0")}` });
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://localhost:${PORT}`);
  const path = url.pathname.replace(/^\/api\/v1/, "");

  if (path.startsWith("/dashboard/") || path.startsWith("/account/")) {
    if ((await auth(req, res, path)) === false) send(res, 404, { detail: "Not found." });
    return;
  }
  if (path.startsWith("/analytics/") || path.startsWith("/__test/")) {
    const ctx = { req, res, path, url, send, readJson };
    for (const area of PUBLIC_AREAS) if ((await area(ctx)) !== false) return;
    return send(res, 404, { detail: "Not found." });
  }
  if (req.method === "POST" && path === "/enquiries/") return postEnquiry(req, res);
  if (req.method !== "GET") return send(res, 405, { detail: "Method not allowed." });

  try {
    const name = fixtureName(path, url.searchParams);
    let body = name ? await readFixture(name) : undefined;
    // Posts published from the dashboard join the journal's fixtures.
    const posted = path.startsWith("/posts/") ? livePosts() : [];
    if (path === "/posts/" && Array.isArray(body)) {
      const cards = posted.map((p) => Object.fromEntries(Object.entries(p).filter(([k]) => k !== "body" && k !== "seo")));
      body = [...cards, ...body].sort((a, b) => b.published_at.localeCompare(a.published_at));
    } else if (body === undefined && path.startsWith("/posts/")) {
      body = posted.find((p) => path === `/posts/${p.slug}/`);
    }
    if (body === undefined) return send(res, 404, { detail: "Not found." });
    body = withPhotos(body, {
      photos: (await readFixture("_photos.json")) ?? {},
      videos: (await readFixture("_videos.json")) ?? {},
    });

    const list = path.split("/").filter(Boolean);
    if (list.length === 1 && PAGINATED.has(list[0])) {
      const service = url.searchParams.get("service");
      const medium = url.searchParams.get("medium");
      if (medium && !MEDIUMS.has(medium)) return send(res, 400, { medium: ["Choose photo, video or mixed."] });
      if (service) body = body.filter((p) => p.services?.some((s) => s.slug === service));
      if (medium) body = body.filter((p) => p.medium === medium);
      body = paginate(body, url.searchParams, path);
    }
    return send(res, 200, body);
  } catch (error) {
    return send(res, 500, { detail: String(error) });
  }
});

server.listen(PORT, () => {
  console.log(`Mock API on http://localhost:${PORT}/api/v1`);
});


/*
 * The enquiries inbox (dashboard-api.md §7). Changes are kept per sign-in
 * (per access token), so tests running side by side don't see each other's
 * edits.
 */
const enquiry = (id, reference, kind, status, name, email, phone, service, created_at, extra = {}) => ({
  id,
  reference,
  kind,
  kind_label: kind === "booking" ? "Book a project" : "Contact",
  status,
  status_label: { new: "New", in_progress: "In progress", quoted: "Quoted", booked: "Booked", completed: "Completed", closed: "Closed", spam: "Spam" }[status],
  name,
  email,
  phone,
  service: service ? service[0] : null,
  service_title: service ? service[1] : "",
  service_slug: "",
  preferred_date: null,
  location: "",
  budget: null,
  budget_label: "",
  budget_version: "",
  description: "",
  consent: true,
  assigned_to: null,
  assigned_to_name: "",
  internal_notes: "",
  is_demo: true,
  created_at,
  updated_at: created_at,
  ...extra,
});
const ENQUIRIES = [
  enquiry(6, "BZL-2026-0006", "booking", "new", "Akosua Frimpong", "akosua@example.com", "0241234567", [2, "Live Streaming"], "2026-12-21T10:20:00Z", {
    preferred_date: "2027-01-17",
    location: "Christ Temple, Abossey Okai",
    budget_label: "GH₵ 10,000 to 25,000",
    budget_version: "2026 price list",
    description: "We'd like our church's anniversary service streamed live to YouTube and Facebook, with two cameras.",
  }),
  enquiry(5, "BZL-2026-0005", "booking", "new", "Ebo Quansah", "ebo@example.com", "+233201112222", [1, "Videography and Cinematography"], "2026-12-20T15:05:00Z", {
    location: "Cape Coast",
    description: "Wedding film for March. Ceremony and reception.",
  }),
  enquiry(4, "BZL-2026-0004", "contact", "new", "Adjoa Mensah", "adjoa@example.com", "", null, "2026-12-19T09:40:00Z", {
    description: "Do you also do photography for product catalogues?",
  }),
  enquiry(3, "BZL-2026-0003", "booking", "in_progress", "Kofi Owusu", "kofi@example.com", "0277654321", [3, "Documentaries"], "2026-12-15T12:00:00Z", {
    assigned_to: 3,
    assigned_to_name: "Efua Owusu",
    internal_notes: "Called on Tuesday. Sending a quote this week.",
    description: "A short documentary on our cocoa cooperative in Ashanti.",
  }),
  enquiry(2, "BZL-2026-0002", "booking", "quoted", "Nana Yaa Asantewaa", "nanayaa@example.com", "0509876543", [2, "Live Streaming"], "2026-12-10T08:30:00Z"),
  enquiry(1, "BZL-2026-0001", "booking", "completed", "Kwame Boateng", "kwame@example.com", "0244000000", [1, "Videography and Cinematography"], "2026-11-28T16:45:00Z"),
];
/** Edits per access token: token -> { id -> changed fields }. */
const EDITS = new Map();

function enquiriesFor(token) {
  const edits = EDITS.get(token) ?? {};
  return ENQUIRIES.map((e) => ({ ...e, ...(edits[e.id] ?? {}) }));
}

async function enquiries(req, res, path, user) {
  const token = (req.headers.authorization ?? "").replace(/^Bearer\s+/i, "");
  const url = new URL(req.url ?? "/", "http://mock");
  const all = enquiriesFor(token);

  if (req.method === "GET" && path === "/dashboard/enquiries/stats/") {
    const live = all.filter((e) => e.status !== "spam");
    const by_status = {};
    for (const e of live) by_status[e.status] = (by_status[e.status] ?? 0) + 1;
    const weekAgo = Date.parse("2026-12-14T00:00:00Z");
    return send(res, 200, {
      new: by_status.new ?? 0,
      in_progress: by_status.in_progress ?? 0,
      this_week: live.filter((e) => Date.parse(e.created_at) >= weekAgo).length,
      by_status,
      by_service: [],
    });
  }

  const filtered = () => {
    const status = url.searchParams.get("status");
    const kind = url.searchParams.get("kind");
    const search = (url.searchParams.get("search") ?? "").toLowerCase();
    return all.filter(
      (e) =>
        (!status || e.status === status) &&
        (!kind || e.kind === kind) &&
        (!search || [e.reference, e.name, e.email, e.phone, e.description].some((v) => v.toLowerCase().includes(search))),
    );
  };

  if (req.method === "GET" && path === "/dashboard/enquiries/export/") {
    if (!user.permissions.can_export) return send(res, 403, { detail: "Your role doesn't allow this action." });
    const format = url.searchParams.get("format") ?? "csv";
    const rows = filtered().map((e) => [e.reference, e.name, e.email, e.status_label].join(","));
    res.writeHead(200, {
      "Content-Type": format === "xlsx" ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" : "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="enquiries-2026-12-21.${format}"`,
    });
    res.end(["Reference,Name,Email,Status", ...rows].join("\n"));
    return;
  }

  if (req.method === "GET" && path === "/dashboard/enquiries/") {
    const rows = filtered();
    const size = Number(url.searchParams.get("page_size") ?? 25);
    const page = Number(url.searchParams.get("page") ?? 1);
    const start = (page - 1) * size;
    if (page > 1 && start >= rows.length) return send(res, 404, { detail: "Invalid page." });
    return send(res, 200, {
      count: rows.length,
      next: start + size < rows.length ? `page=${page + 1}` : null,
      previous: page > 1 ? `page=${page - 1}` : null,
      results: rows.slice(start, start + size),
    });
  }

  const one = /^\/dashboard\/enquiries\/(\d+)\/$/.exec(path);
  const found = one && all.find((e) => e.id === Number(one[1]));
  if (one && !found) return send(res, 404, { detail: "No Enquiry matches the given query." });
  if (req.method === "GET" && found) return send(res, 200, found);
  if (req.method === "PATCH" && found) {
    const body = await readJson(req);
    const STATUSES = ["new", "in_progress", "quoted", "booked", "completed", "closed", "spam"];
    if (body.status !== undefined && !STATUSES.includes(body.status)) {
      return send(res, 400, { status: [`"${body.status}" is not a valid choice.`] });
    }
    const staffIds = USERS.filter((u) => u.role !== "customer").map((u) => u.id);
    if (body.assigned_to != null && !staffIds.includes(Number(body.assigned_to))) {
      return send(res, 400, { assigned_to: ["Assign enquiries to an active staff member."] });
    }
    const change = {};
    if (body.status !== undefined) change.status = body.status;
    if (body.internal_notes !== undefined) change.internal_notes = String(body.internal_notes);
    if (body.assigned_to !== undefined) {
      change.assigned_to = body.assigned_to === null ? null : Number(body.assigned_to);
      change.assigned_to_name = change.assigned_to ? USERS.find((u) => u.id === change.assigned_to)?.name ?? "" : "";
    }
    change.updated_at = new Date().toISOString();
    const edits = EDITS.get(token) ?? {};
    edits[found.id] = { ...(edits[found.id] ?? {}), ...change };
    EDITS.set(token, edits);
    return send(res, 200, { ...found, ...edits[found.id] });
  }
  return false;
}
