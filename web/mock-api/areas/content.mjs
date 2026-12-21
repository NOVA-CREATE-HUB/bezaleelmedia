// Mock endpoints for the content screens: projects, services, pages,
// testimonials and clients (dashboard-api.md §4), with the publishing
// workflow and its role rules. Changes are kept per sign-in (per access
// token), so tests running side by side don't see each other's edits.
// The list rows match what server.mjs's overview used to serve, so the
// overview's numbers stay the same.

const TYPES = ["projects", "services", "pages", "testimonials", "clients"];
const WORKFLOW = new Set(["projects", "services", "pages", "testimonials"]);
const PREVIEW = { projects: "portfolio.project", services: "services.service", pages: "pages.page" };
const PUBLISHER_ONLY = "Your role doesn't allow this action.";
const LIVE_ONLY = "Published items can only be edited by a Publisher. Ask a Publisher or unpublish it first.";

const seo = () => ({ title: "", description: "", share_image: null });
const meta = (status, updated_at, updated_by_name, extra = {}) => ({
  status,
  published_at: status === "published" ? updated_at : null,
  is_demo: true,
  created_at: "2026-11-20T09:00:00Z",
  updated_at,
  updated_by_name,
  ...extra,
});
const project = (id, title, status, updated_at, by, extra = {}) => ({
  id,
  title,
  slug: title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, ""),
  client: null,
  client_name_override: "",
  services: [1],
  medium: "mixed",
  year: 2026,
  location: "Accra",
  summary: `${title}, shot and edited by the Bezaleel crew.`,
  cover: 1,
  cover_image: null,
  body: [{ id: "intro", type: "rich_text", value: "<p>How the day came together.</p>" }],
  credits: [{ role: "Director", name: "Kojo Asante" }],
  gallery: [],
  videos: [],
  is_featured: false,
  featured_order: 0,
  seo: seo(),
  ...meta(status, updated_at, by),
  ...extra,
});

const SEED = {
  projects: [
    // No cover yet, so publishing it lists what's missing.
    project(1, "Asante Wedding Film, Kumasi", "draft", "2026-12-20T16:40:00Z", "Kojo Asante", { cover: null, summary: "" }),
    project(2, "Accra Fashion Week Livestream", "in_review", "2026-12-21T09:15:00Z", "Kojo Asante"),
    project(3, "Volta River Documentary", "published", "2026-12-12T11:00:00Z", "Efua Owusu"),
    project(4, "MTN Brand Campaign Stills", "published", "2026-12-05T14:20:00Z", "Efua Owusu"),
  ],
  services: [
    {
      id: 1,
      title: "Videography and Cinematography",
      slug: "videography",
      summary: "Films for weddings, brands and events.",
      cover: 1,
      cover_image: null,
      body: [],
      order: 0,
      is_featured: true,
      featured_order: 0,
      seo: seo(),
      ...meta("published", "2026-11-28T10:00:00Z", "Yaw Boateng"),
    },
    {
      id: 2,
      title: "Live Streaming",
      slug: "live-streaming",
      summary: "Multi-camera streams for churches, conferences and launches.",
      cover: 1,
      cover_image: null,
      body: [],
      order: 1,
      is_featured: false,
      featured_order: 0,
      seo: seo(),
      ...meta("in_review", "2026-12-19T13:05:00Z", "Kojo Asante"),
    },
  ],
  pages: [
    {
      id: 1,
      title: "About Bezaleel",
      path: "/about/",
      intro: "",
      body: [{ id: "a1", type: "rich_text", value: "<p>Who we are.</p>" }],
      show_in_menus: true,
      seo: seo(),
      ...meta("draft", "2026-12-18T08:30:00Z", "Kojo Asante"),
    },
  ],
  testimonials: [
    {
      id: 1,
      quote: "They told our story beautifully.",
      author_name: "Nana Ama Serwaa",
      author_role: "Bride",
      company: "",
      client: null,
      project: null,
      photo: null,
      photo_image: null,
      is_featured: false,
      order: 0,
      from_customer: false,
      ...meta("in_review", "2026-12-17T15:45:00Z", "Kojo Asante"),
    },
  ],
  clients: [
    {
      id: 1,
      name: "Volta Fresh Foods",
      logo: null,
      logo_image: null,
      website: "https://volta.example",
      sector: "Food",
      show_logo: true,
      order: 0,
      is_demo: true,
      created_at: "2026-11-01T10:00:00Z",
      updated_at: "2026-11-01T10:00:00Z",
    },
  ],
};

/** Per sign-in copies of the content. */
const STATE = new Map();
function stateFor(token) {
  if (!STATE.has(token)) STATE.set(token, structuredClone(SEED));
  return STATE.get(token);
}

const nameOf = (type, row) => String((type === "testimonials" ? row.author_name : type === "clients" ? row.name : row.title) ?? "");

function goLiveErrors(type, row) {
  const errors = [];
  if (type === "projects") {
    if (!row.cover) errors.push("Add a cover image.");
    if (!String(row.summary ?? "").trim()) errors.push("Write a short summary.");
    if (!row.services?.length) errors.push("Choose at least one service.");
  } else if (type === "services") {
    if (!row.cover) errors.push("Add a cover image.");
    if (!String(row.summary ?? "").trim()) errors.push("Write a short summary.");
  } else if (type === "pages") {
    if (!String(row.title ?? "").trim()) errors.push("Add a title.");
    if (!row.body?.length) errors.push("Add some content to the page body.");
  } else if (type === "testimonials") {
    if (!String(row.quote ?? "").trim()) errors.push("Add the quote.");
    if (!String(row.author_name ?? "").trim()) errors.push("Add who said it.");
  }
  return errors;
}

function validate(type, body, creating) {
  const errors = {};
  const required = type === "testimonials" ? ["quote", "author_name"] : type === "clients" ? ["name"] : ["title"];
  if (type === "pages") required.push("path");
  for (const key of required) {
    if ((creating || key in body) && !String(body[key] ?? "").trim()) errors[key] = ["This field is required."];
  }
  if (body.seo?.title && body.seo.title.length > 70) errors.seo = { title: ["Ensure this field has no more than 70 characters."] };
  return errors;
}

const slugify = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

export default async function content(ctx) {
  const { req, res, path, url, user, send, readJson } = ctx;
  const m = /^\/dashboard\/(projects|services|pages|testimonials|clients)\/(?:(\d+)\/(?:(submit|publish|unpublish|reject|preview-link)\/)?)?$/.exec(path);
  if (!m) return false;
  const [, type, idText, step] = m;
  if (!TYPES.includes(type)) return false;
  if (!user) return send(res, 401, { detail: "Given token not valid for any token type" });
  if (user.role === "customer") return send(res, 403, { detail: "This area is for Bezaleel staff only." });

  const token = (req.headers.authorization ?? "").replace(/^Bearer\s+/i, "");
  const rows = stateFor(token)[type];
  const canPublish = user.permissions.can_publish;
  const now = () => new Date().toISOString();

  if (!idText) {
    if (req.method === "GET") {
      const status = url.searchParams.get("status");
      const search = (url.searchParams.get("search") ?? "").toLowerCase();
      const size = Number(url.searchParams.get("page_size") ?? 25);
      const page = Number(url.searchParams.get("page") ?? 1);
      const ordering = url.searchParams.get("ordering") ?? "-updated_at";
      const found = rows
        .filter((r) => !status || r.status === status)
        .filter((r) => !search || [nameOf(type, r), r.summary, r.quote, r.sector, r.path].some((v) => String(v ?? "").toLowerCase().includes(search)))
        .sort((a, b) =>
          ordering === "order" ? (a.order ?? 0) - (b.order ?? 0) : ordering === "title" ? nameOf(type, a).localeCompare(nameOf(type, b)) : b.updated_at.localeCompare(a.updated_at),
        );
      const start = (page - 1) * size;
      if (page > 1 && start >= found.length) return send(res, 404, { detail: "Invalid page." });
      return send(res, 200, {
        count: found.length,
        next: start + size < found.length ? `?page=${page + 1}` : null,
        previous: page > 1 ? `?page=${page - 1}` : null,
        results: found.slice(start, start + size),
      });
    }
    if (req.method === "POST") {
      const body = await readJson(req);
      const errors = validate(type, body, true);
      if (Object.keys(errors).length) return send(res, 400, errors);
      const id = Math.max(0, ...rows.map((r) => r.id)) + 1;
      const base = structuredClone(SEED[type][0]);
      for (const key of Object.keys(base)) if (Array.isArray(base[key])) base[key] = [];
      const row = {
        ...base,
        cover: null,
        logo: null,
        photo: null,
        summary: "",
        ...body,
        id,
        slug: body.slug || slugify(nameOf(type, body)),
        is_demo: false,
        created_at: now(),
        updated_at: now(),
        updated_by_name: user.name,
      };
      if (WORKFLOW.has(type)) {
        row.status = "draft";
        row.published_at = null;
      }
      rows.push(row);
      return send(res, 201, row);
    }
    return false;
  }

  const row = rows.find((r) => r.id === Number(idText));
  if (!row) return send(res, 404, { detail: "Not found." });

  if (!step) {
    if (req.method === "GET") return send(res, 200, row);
    if (req.method === "PATCH") {
      if (WORKFLOW.has(type) && row.status === "published" && !canPublish) return send(res, 403, { detail: LIVE_ONLY });
      const body = await readJson(req);
      const errors = validate(type, body, false);
      if (Object.keys(errors).length) return send(res, 400, errors);
      for (const key of ["id", "status", "published_at", "is_demo", "created_at", "updated_at", "updated_by_name"]) delete body[key];
      Object.assign(row, body, { updated_at: now(), updated_by_name: user.name });
      return send(res, 200, row);
    }
    if (req.method === "DELETE") {
      if (!user.permissions.can_delete) return send(res, 403, { detail: PUBLISHER_ONLY });
      rows.splice(rows.indexOf(row), 1);
      return send(res, 204);
    }
    return false;
  }

  if (req.method !== "POST") return false;
  if (!WORKFLOW.has(type)) return send(res, 404, { detail: "Not found." });
  const done = () => {
    row.updated_at = now();
    row.updated_by_name = user.name;
    return send(res, 200, row);
  };
  const bad = (message) => send(res, 400, { non_field_errors: [message] });

  if (step === "preview-link") {
    if (!PREVIEW[type]) return send(res, 400, { detail: "This content has no public page to preview." });
    const t = `mock.preview.${type}.${row.id}`;
    return send(res, 200, {
      url: `http://localhost:5173/preview?content_type=${PREVIEW[type]}&token=${t}`,
      token: t,
      expires_at: new Date(Date.now() + 3600_000).toISOString(),
    });
  }
  if (step === "submit") {
    if (row.status !== "draft") return bad("Only drafts can be submitted for review.");
    row.status = "in_review";
    return done();
  }
  if (!canPublish) return send(res, 403, { detail: PUBLISHER_ONLY });
  if (step === "publish") {
    if (!["draft", "in_review"].includes(row.status)) return bad("Only drafts or items in review can be published.");
    const errors = goLiveErrors(type, row);
    if (errors.length) return send(res, 400, { non_field_errors: errors });
    row.status = "published";
    row.published_at = now();
    return done();
  }
  if (step === "unpublish") {
    if (row.status !== "published") return bad("Only published items can be unpublished.");
    row.status = "draft";
    return done();
  }
  if (step === "reject") {
    if (row.status !== "in_review") return bad("Only items in review can be sent back.");
    row.status = "draft";
    return done();
  }
  return false;
}
