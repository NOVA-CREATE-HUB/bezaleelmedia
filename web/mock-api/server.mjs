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
  can_manage_settings: false,
  can_manage_menus: false,
  can_manage_users: false,
  can_view_activity: false,
};
const USERS = [
  { id: 1, name: "Ama Mensah", email: "customer@e2e.test", role: "customer", permissions: NONE },
  { id: 2, name: "Kojo Asante", email: "editor@e2e.test", role: "editor", permissions: NONE },
  {
    id: 3,
    name: "Efua Owusu",
    email: "publisher@e2e.test",
    role: "publisher",
    permissions: { ...NONE, can_publish: true, can_delete: true, can_export: true, can_manage_menus: true },
  },
  {
    id: 4,
    name: "Yaw Boateng",
    email: "admin@e2e.test",
    role: "administrator",
    permissions: {
      can_publish: true,
      can_delete: true,
      can_export: true,
      can_manage_settings: true,
      can_manage_menus: true,
      can_manage_users: true,
      can_view_activity: true,
    },
  },
];

/** Not real JWTs: an opaque token that names the user. Enough for a stand-in. */
const token = (kind, user) => `mock.${kind}.${user.id}.${Date.now().toString(36)}`;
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
    const user = USERS.find((u) => u.email === String(email ?? "").trim().toLowerCase());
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
    return send(res, 200, { access: token("access", user), refresh: token("refresh", user), user });
  }
  if (req.method === "POST" && path === "/dashboard/auth/refresh/") {
    const user = userFromToken((await readJson(req)).refresh, "refresh");
    if (!user) return send(res, 401, { detail: "Token is invalid or expired" });
    return send(res, 200, { access: token("access", user), refresh: token("refresh", user) });
  }
  if (req.method === "POST" && path === "/dashboard/auth/logout/") {
    return send(res, 204);
  }
  if (req.method === "GET" && path === "/dashboard/me/") {
    const bearer = (req.headers.authorization ?? "").replace(/^Bearer\s+/i, "");
    const user = userFromToken(bearer, "access");
    if (!user) return send(res, 401, { detail: "Authentication credentials were not provided." });
    return send(res, 200, user);
  }
  return false;
}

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
