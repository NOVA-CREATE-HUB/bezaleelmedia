// A stand-in for the Django API while the backend is being built, and the
// fixed data the e2e suite runs against. It serves the JSON files in
// ./fixtures in the shapes agreed with the backend (public-api.md), and the
// sign-in endpoints from dashboard-api.md §2.
// No dependencies: `node mock-api/server.mjs`. Port: MOCK_API_PORT (4010).
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const PORT = Number(process.env.MOCK_API_PORT ?? 4010);
const FIXTURES = join(dirname(fileURLToPath(import.meta.url)), "fixtures");

/** API path (under /api/v1) to fixture file. */
const ROUTES = {
  "/site/": "site.json",
  "/home/": "home.json",
};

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
const token = (kind, user) => `mock.${kind}.${user.id}.${Date.now().toString(36)}`;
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
  // Everything below needs a signed-in member of staff.
  const user = userFromToken((req.headers.authorization ?? "").replace(/^Bearer\s+/i, ""), "access");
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

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://localhost:${PORT}`);
  const path = url.pathname.replace(/^\/api\/v1/, "");

  if (path.startsWith("/dashboard/") || path.startsWith("/account/")) {
    if ((await auth(req, res, path)) === false) send(res, 404, { detail: "Not found." });
    return;
  }

  const file = ROUTES[path];
  if (req.method !== "GET" || !file) {
    send(res, 404, { detail: "Not found." });
    return;
  }
  try {
    const body = await readFile(join(FIXTURES, file), "utf8");
    res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    res.end(body);
  } catch (error) {
    send(res, 500, { detail: String(error) });
  }
});

server.listen(PORT, () => {
  console.log(`Mock API on http://localhost:${PORT}/api/v1`);
});
