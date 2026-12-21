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

async function enquiry(req, res) {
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
  if (req.method === "POST" && path === "/enquiries/") return enquiry(req, res);
  if (req.method !== "GET") return send(res, 405, { detail: "Method not allowed." });

  try {
    const name = fixtureName(path, url.searchParams);
    let body = name ? await readFixture(name) : undefined;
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
