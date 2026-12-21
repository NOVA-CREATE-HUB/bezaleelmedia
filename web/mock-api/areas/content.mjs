// Mock endpoints for the content screens: projects, services, pages,
// journal posts, testimonials and clients (dashboard-api.md §4), with the publishing
// workflow and its role rules. Changes are kept per sign-in (per access
// token), so tests running side by side don't see each other's edits.
// The list rows match what server.mjs's overview used to serve, so the
// overview's numbers stay the same.

const TYPES = ["projects", "services", "pages", "posts", "testimonials", "clients"];
const WORKFLOW = new Set(["projects", "services", "pages", "posts", "testimonials"]);
const PREVIEW = { projects: "portfolio.project", services: "services.service", pages: "pages.page", posts: "blog.post" };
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

/*
 * Journal posts. Posts 1 to 3 are the public journal's fixtures
 * (fixtures/posts.json), with the media library's matching photos as
 * covers. Post 4 is a draft with no cover or excerpt yet; post 5 is ready
 * and waiting for a Publisher.
 */
const post = (id, title, slug, status, updated_at, by, extra = {}) => ({
  id,
  title,
  slug,
  excerpt: "",
  cover: null,
  cover_image: null,
  body: [],
  category: "news",
  tags: "",
  author: 2,
  author_name: "",
  byline: "Bezaleel team",
  services: [],
  is_featured: false,
  reading_minutes: 1,
  seo: seo(),
  ...meta(status, updated_at, by),
  ...extra,
});

const SEED = {
  posts: [
    post(1, "How we light a kente wedding at golden hour", "lighting-a-kente-wedding", "published", "2026-12-12T09:00:00Z", "Efua Owusu", {
      excerpt: "Kente is loud in the best way. Here is how we keep its colour true when the sun drops fast.",
      cover: 1,
      category: "guides",
      tags: "weddings, kente, lighting",
      author_name: "Bezaleel team",
      body: [{ id: "p1", type: "rich_text", value: "<p>Golden hour in Kumasi lasts about twenty minutes. We plan the whole day around it.</p>" }],
      reading_minutes: 4,
    }),
    post(2, "Five things to settle before you go live", "before-you-go-live", "published", "2026-11-28T09:00:00Z", "Efua Owusu", {
      excerpt: "Bandwidth, backups and who holds the mic. The checklist we run before every stream.",
      cover: 7,
      category: "guides",
      tags: "live streaming, checklist",
      author_name: "Bezaleel team",
      body: [{ id: "p1", type: "rich_text", value: "<p>A recording can be fixed in the edit. A live stream cannot.</p>" }],
      reading_minutes: 5,
    }),
    post(3, "Behind the cut: A day in Makola", "behind-the-cut-makola", "published", "2026-11-10T09:00:00Z", "Efua Owusu", {
      excerpt: "Forty hours of market life became nine minutes. What we kept, and what it cost to leave out.",
      cover: 8,
      category: "behind_the_scenes",
      tags: "documentary, editing, Accra",
      author_name: "Bezaleel team",
      body: [{ id: "p1", type: "rich_text", value: "<p>We filmed Makola for five days, from the first trotro to the last kenkey seller.</p>" }],
      reading_minutes: 6,
    }),
    // No cover or excerpt yet, so publishing it lists what's missing.
    post(4, "Filming the Odwira durbar in Akropong", "filming-the-odwira-durbar", "draft", "2026-12-19T10:20:00Z", "Kojo Asante", {
      category: "behind_the_scenes",
      body: [{ id: "p1", type: "rich_text", value: "<p>Notes from the day so far.</p>" }],
    }),
    post(5, "What to wear for a family shoot in Aburi", "what-to-wear-family-shoot-aburi", "in_review", "2026-12-16T11:30:00Z", "Kojo Asante", {
      excerpt: "Colours that sit well against the hills, and why matching outfits rarely look as good as you hope.",
      cover: 2,
      category: "guides",
      tags: "family, portraits, Aburi",
      body: [
        { id: "p1", type: "rich_text", value: "<p>Aburi is green almost all year. Warm colours stand out against it; bright white rarely does.</p>" },
        { id: "p2", type: "heading", value: { text: "Pick a palette, not a uniform", level: 2 } },
        { id: "p3", type: "rich_text", value: "<p>Choose two or three colours for the family and let each person wear them their own way.</p>" },
      ],
      reading_minutes: 1,
    }),
  ],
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

/** The library's demo photo behind each image ID (areas/media.mjs), for public post covers. */
const PHOTO_OF = { 1: "wedding", 2: "festival", 3: "crew", 4: "aerial", 5: "fashion", 6: "conference", 7: "broadcast", 8: "market", 9: "choir", 10: "grading" };
const FIXTURE_SLUGS = new Set(SEED.posts.filter((p) => p.status === "published").map((p) => p.slug));

/**
 * Posts published from the dashboard, in any sign-in's copy, in the public
 * API's shape, newest first. The public journal (server.mjs) shows them
 * beside its fixtures, so a post a Publisher puts live appears on /journal.
 * Covers are "@photo:" names, which server.mjs turns into image objects.
 */
export function livePosts() {
  const bySlug = new Map();
  for (const state of STATE.values()) {
    for (const p of state.posts) {
      if (p.status !== "published" || FIXTURE_SLUGS.has(p.slug)) continue;
      const shown = bySlug.get(p.slug);
      if (shown && shown.published_at >= p.published_at) continue;
      bySlug.set(p.slug, {
        slug: p.slug,
        title: p.title,
        excerpt: p.excerpt,
        cover: p.cover && PHOTO_OF[p.cover] ? `@photo:${PHOTO_OF[p.cover]}` : null,
        published_at: p.published_at,
        author_name: p.author_name || p.byline || "Bezaleel team",
        reading_minutes: p.reading_minutes,
        is_demo: p.is_demo,
        // Only text and headings: the dashboard stores images as IDs.
        body: p.body.filter((b) => b.type === "rich_text" || b.type === "heading" || b.type === "quote"),
        seo: { title: p.seo?.title || p.title, description: p.seo?.description || p.excerpt, share_image: null },
      });
    }
  }
  return [...bySlug.values()].sort((a, b) => b.published_at.localeCompare(a.published_at));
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
  } else if (type === "posts") {
    if (!row.cover) errors.push("Add a cover image.");
    if (!String(row.excerpt ?? "").trim()) errors.push("Write a short excerpt for the journal list.");
    if (!row.body?.length) errors.push("Write the article body.");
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

/** What the backend works out for a post: the byline and the reading time (200 words a minute). */
function postDetails(row, user) {
  const words = row.body
    .map((b) => (typeof b.value === "string" ? b.value : Object.values(b.value ?? {}).filter((v) => typeof v === "string").join(" ")))
    .join(" ")
    .replace(/<[^>]+>/g, " ")
    .split(/\s+/)
    .filter(Boolean).length;
  row.reading_minutes = Math.max(1, Math.ceil(words / 200));
  row.byline = row.author_name || user.name;
}

const slugify = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

export default async function content(ctx) {
  const { req, res, path, url, user, send, readJson } = ctx;
  const m = /^\/dashboard\/(projects|services|pages|posts|testimonials|clients)\/(?:(\d+)\/(?:(submit|publish|unpublish|reject|preview-link)\/)?)?$/.exec(path);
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
        .filter((r) => !search || [nameOf(type, r), r.summary, r.excerpt, r.tags, r.quote, r.sector, r.path].some((v) => String(v ?? "").toLowerCase().includes(search)))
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
        excerpt: "",
        tags: "",
        author_name: "",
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
      if (type === "posts") postDetails(row, user);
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
      if (type === "posts") postDetails(row, user);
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
