// Mock endpoints for the media library and videos (dashboard-api.md §5),
// in the shapes of Bezaleel-Media-Backend/apps/media_library. Changes are
// kept per sign-in (per access token), so tests running side by side don't
// see each other's uploads. Uploads always use the "direct" method.
//
// Fixed data: 14 files, 2 of them images without alt text (the overview's
// tile counts them). Image 1 is a project's cover and image 2 is video 1's
// poster, so deleting either answers 409.

const BASE = "/dashboard/";

/** A tiny SVG as a data URL, so the mock needs no image files. */
const swatch = (hue, label) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800"><rect width="1200" height="800" fill="hsl(${hue} 35% 32%)"/><circle cx="600" cy="400" r="190" fill="hsl(${hue} 60% 70%)"/><text x="60" y="740" font-family="sans-serif" font-size="56" fill="#fff">${label}</text></svg>`,
  )}`;

const image = (id, url, alt, focal = null) => ({
  id,
  alt,
  width: 1200,
  height: 800,
  focal_point: focal,
  renditions: [
    { width: 480, url },
    { width: 800, url },
    { width: 1200, url },
  ],
  placeholder: "",
  caption: "",
  credit: "",
});

const STAMP = "2026-12-10T09:00:00Z";

function asset(id, title, alt, extra = {}) {
  const kind = extra.kind ?? "image";
  const url = kind === "image" ? swatch((id * 37) % 360, title.split(",")[0]) : `https://files.example/${id}`;
  const focal = extra.focal_point ?? null;
  return {
    id,
    kind,
    url,
    image: kind === "image" ? image(id, url, extra.is_decorative ? "" : alt, focal) : null,
    title,
    alt_text: alt,
    is_decorative: false,
    caption: "",
    credit: "Bezaleel Media",
    licence: "Bezaleel own work",
    collection: null,
    tags: [],
    width: kind === "image" ? 1200 : null,
    height: kind === "image" ? 800 : null,
    focal_point: focal,
    file_size: 480_000 + id * 13_000,
    mime_type: kind === "image" ? "image/jpeg" : kind === "video" ? "video/mp4" : "application/pdf",
    is_demo: true,
    uploaded_by_name: "Kojo Asante",
    created_at: `2026-12-${String(20 - (id % 15)).padStart(2, "0")}T10:00:00Z`,
    updated_at: STAMP,
    ...extra,
  };
}

function freshState() {
  return {
    next: 100,
    collections: [
      { id: 1, name: "Weddings", slug: "weddings" },
      { id: 2, name: "Corporate", slug: "corporate" },
    ],
    assets: [
      asset(1, "Asante wedding, first dance", "The couple's first dance under string lights in Kumasi.", { collection: 1, focal_point: { x: 0.45, y: 0.4 } }),
      asset(2, "Harvest Convention stage", "Worship team on a lit stage at the Harvest Convention.", { collection: 2 }),
      asset(3, "Crew on set, Labadi", "A camera operator framing a shot on Labadi beach."),
      asset(4, "Volta river at dawn", "Fishing canoes on the Volta river at sunrise."),
      asset(5, "Studio portrait, Ama", "Portrait of a woman in kente against a grey backdrop."),
      asset(6, "Conference panel, Accra", "Four panellists speaking at a business conference in Accra.", { collection: 2 }),
      asset(7, "Livestream control desk", "A vision mixer and monitors in a livestream control room."),
      asset(8, "Drone over Cape Coast", "Aerial view of Cape Coast Castle and the shoreline."),
      asset(9, "Bride and bridesmaids", "A bride laughing with her bridesmaids before the ceremony.", { collection: 1 }),
      asset(10, "Behind the scenes, campaign", "Lighting crew setting up for a brand campaign shoot."),
      asset(11, "Production brief template", "", { kind: "document" }),
      asset(12, "Showreel 2026 master", "", { kind: "video" }),
      asset(13, "Untitled upload 0413", ""),
      asset(14, "Untitled upload 0414", ""),
    ],
    videos: [
      video(1, "Bezaleel showreel 2026", "https://www.youtube.com/watch?v=aqz-KE-bpKQ", { poster: 2, is_showreel: true, is_main_showreel: true, showreel_order: 0 }),
      video(2, "Asante wedding film", "https://vimeo.com/76979871", { is_showreel: true, showreel_order: 1 }),
      video(3, "Harvest Convention highlights", "https://www.youtube.com/watch?v=ScMzIvxBSi4", {}),
    ],
  };
}

function video(id, title, url, extra) {
  const yt = /(?:v=|youtu\.be\/)([A-Za-z0-9_-]{11})/.exec(url);
  const vm = /vimeo\.com\/(\d+)/.exec(url);
  return {
    id,
    title,
    provider: yt ? "youtube" : vm ? "vimeo" : "file",
    url,
    embed_url: yt ? `https://www.youtube-nocookie.com/embed/${yt[1]}` : vm ? `https://player.vimeo.com/video/${vm[1]}` : "",
    file: null,
    poster: null,
    poster_image: null,
    duration_seconds: null,
    is_showreel: false,
    showreel_order: 0,
    is_main_showreel: false,
    is_demo: true,
    created_at: `2026-12-1${id}T10:00:00Z`,
    updated_at: STAMP,
    ...extra,
  };
}

const STATES = new Map();
function stateFor(req) {
  const key = (req.headers.authorization ?? "").replace(/^Bearer\s+/i, "");
  if (!STATES.has(key)) STATES.set(key, freshState());
  return STATES.get(key);
}

const missingAlt = (a) => a.kind === "image" && !a.is_decorative && !String(a.alt_text).trim();
const ALT_REQUIRED = "Alt text is required so screen-reader users understand the image.";
const FORBIDDEN = { detail: "Your role doesn't allow this action." };

function withImage(a) {
  if (a.kind !== "image" || !a.image) return a;
  return { ...a, image: { ...a.image, alt: a.is_decorative ? "" : a.alt_text, focal_point: a.focal_point, caption: a.caption, credit: a.credit } };
}

function withPoster(state, v) {
  const poster = v.poster ? state.assets.find((a) => a.id === v.poster) : null;
  return { ...v, poster_image: poster?.image ? withImage(poster).image : null };
}

function usagesOf(state, id) {
  const out = [];
  if (id === 1) out.push({ type: "portfolio.project", id: 3, title: "Volta River Documentary", field: "cover" });
  for (const v of state.videos) {
    if (v.poster === id) out.push({ type: "media_library.video", id: v.id, title: v.title, field: "poster" });
    if (v.file === id) out.push({ type: "media_library.video", id: v.id, title: v.title, field: "file" });
  }
  return out;
}

/** Just enough multipart parsing for the upload form: text fields and one file. */
async function readMultipart(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const body = Buffer.concat(chunks);
  const boundary = /boundary=(?:"([^"]+)"|([^;]+))/.exec(req.headers["content-type"] ?? "");
  const fields = {};
  let file = null;
  if (!boundary) return { fields, file };
  const sep = Buffer.from(`--${boundary[1] ?? boundary[2]}`);
  let start = body.indexOf(sep);
  while (start !== -1) {
    const next = body.indexOf(sep, start + sep.length);
    if (next === -1) break;
    const part = body.subarray(start + sep.length + 2, next - 2);
    const split = part.indexOf("\r\n\r\n");
    const head = part.subarray(0, split).toString();
    const content = part.subarray(split + 4);
    const name = /name="([^"]+)"/.exec(head)?.[1];
    const filename = /filename="([^"]*)"/.exec(head)?.[1];
    if (name && filename !== undefined) {
      file = { filename, type: /Content-Type:\s*([^\r\n]+)/i.exec(head)?.[1] ?? "application/octet-stream", data: content };
    } else if (name) {
      const value = content.toString();
      if (name === "tags") (fields.tags ??= []).push(value);
      else fields[name] = value;
    }
    start = next;
  }
  return { fields, file };
}

const RULES = {
  image: { types: ["image/jpeg", "image/png", "image/webp"], max: 15 * 1024 * 1024, label: "JPG, PNG or WebP images up to 15 MB" },
  document: { types: ["application/pdf", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"], max: 20 * 1024 * 1024, label: "PDF or Word documents up to 20 MB" },
  video: { types: ["video/mp4", "video/webm"], max: 60 * 1024 * 1024, label: "MP4 or WebM videos up to 60 MB" },
};

function checkUpload(kind, type, size) {
  const rule = RULES[kind];
  if (!rule) return { kind: ["Choose image, document or video."] };
  if (!rule.types.includes(type)) return { file: [`Unsupported file. Upload ${rule.label}.`] };
  if (size <= 0 || size > rule.max) return { file: [`This file is too large. Upload ${rule.label}.`] };
  return null;
}

/** Applies a PATCH or create body to an asset; returns field errors or null. */
function applyAsset(a, body) {
  const next = { ...a };
  for (const k of ["title", "alt_text", "caption", "credit", "licence"]) if (body[k] !== undefined) next[k] = String(body[k]);
  if (body.is_decorative !== undefined) next.is_decorative = body.is_decorative === true || body.is_decorative === "true";
  if (body.collection !== undefined) next.collection = body.collection === null || body.collection === "" ? null : Number(body.collection);
  if (body.tags !== undefined) next.tags = [...new Set((Array.isArray(body.tags) ? body.tags : [body.tags]).map((t) => String(t).trim()).filter(Boolean))];
  if (body.focal_point !== undefined) {
    const fp = body.focal_point;
    if (fp && (!(fp.x >= 0 && fp.x <= 1) || !(fp.y >= 0 && fp.y <= 1))) {
      return { errors: { focal_point: { x: ["Ensure this value is less than or equal to 1."] } } };
    }
    next.focal_point = fp ? { x: Number(fp.x), y: Number(fp.y) } : null;
  }
  if (missingAlt(next)) return { errors: { alt_text: [ALT_REQUIRED] } };
  next.updated_at = new Date().toISOString();
  return { asset: next };
}

function applyVideo(state, v, body) {
  const next = { ...v };
  for (const k of ["title", "url"]) if (body[k] !== undefined) next[k] = String(body[k]);
  for (const k of ["file", "poster", "duration_seconds"]) if (body[k] !== undefined) next[k] = body[k] === null ? null : Number(body[k]);
  for (const k of ["is_showreel", "is_main_showreel"]) if (body[k] !== undefined) next[k] = Boolean(body[k]);
  if (!next.title.trim()) return { errors: { title: ["This field may not be blank."] } };
  if (next.file) {
    next.provider = "file";
    next.embed_url = "";
  } else {
    const parsed = video(0, "", next.url, {});
    if (parsed.provider === "file") return { errors: { url: ["Paste a YouTube or Vimeo link, or choose an uploaded video file."] } };
    next.provider = parsed.provider;
    next.embed_url = parsed.embed_url;
  }
  if (next.is_main_showreel) {
    next.is_showreel = true;
    for (const other of state.videos) if (other.id !== next.id) other.is_main_showreel = false;
  }
  next.updated_at = new Date().toISOString();
  return { video: next };
}

export default async function media(ctx) {
  const { req, path, url, user, send, readJson } = ctx;
  const res = ctx.res;
  const mine = ["media/", "collections/", "videos/"].some((p) => path.startsWith(BASE + p));
  if (!mine) return false;
  if (!user) return send(res, 401, { detail: "Given token not valid for any token type" });
  if (user.role === "customer") return send(res, 403, { detail: "This area is for Bezaleel staff only." });

  const state = stateFor(req);
  const can = user.permissions ?? {};
  const m = req.method;

  /* ---- Upload step 1 ---- */
  if (m === "POST" && path === "/dashboard/media/upload-url/") {
    const body = await readJson(req);
    const problem = checkUpload(body.kind, body.content_type, Number(body.size));
    return problem ? send(res, 400, problem) : send(res, 200, { method: "direct" });
  }

  /* ---- Media list and create ---- */
  if (path === "/dashboard/media/") {
    if (m === "GET") {
      const p = url.searchParams;
      const q = (p.get("search") ?? "").toLowerCase();
      let rows = state.assets.filter(
        (a) =>
          (!p.get("kind") || a.kind === p.get("kind")) &&
          (!p.get("collection") || a.collection === Number(p.get("collection"))) &&
          (p.get("missing_alt") !== "true" || missingAlt(a)) &&
          (!q || [a.title, a.alt_text, a.caption, a.credit, ...a.tags].some((s) => s.toLowerCase().includes(q))),
      );
      rows = rows.sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id);
      const size = Math.min(200, Number(p.get("page_size") ?? 25));
      const page = Math.max(1, Number(p.get("page") ?? 1));
      const results = rows.slice((page - 1) * size, page * size).map(withImage);
      return send(res, 200, { count: rows.length, next: page * size < rows.length ? "next" : null, previous: page > 1 ? "previous" : null, results });
    }
    if (m === "POST") {
      const { fields, file } = (req.headers["content-type"] ?? "").startsWith("multipart/")
        ? await readMultipart(req)
        : { fields: await readJson(req), file: null };
      if (!file) return send(res, 400, { key: ["Upload the file first, then save it."] });
      const kind = fields.kind ?? "image";
      const problem = checkUpload(kind, file.type, file.data.length);
      if (problem) return send(res, 400, problem);
      const id = state.next++;
      const dataUrl = `data:${file.type};base64,${file.data.toString("base64")}`;
      const base = asset(id, fields.title || file.filename.replace(/\.[^.]+$/, ""), "", {
        kind,
        url: dataUrl,
        image: kind === "image" ? image(id, dataUrl, "") : null,
        credit: "",
        licence: "",
        file_size: file.data.length,
        mime_type: file.type,
        is_demo: false,
        uploaded_by_name: user.name,
        created_at: new Date().toISOString(),
      });
      const { asset: made, errors } = applyAsset(base, { ...fields, title: fields.title || base.title });
      if (errors) return send(res, 400, errors);
      state.assets.unshift(made);
      return send(res, 201, withImage(made));
    }
  }

  /* ---- One asset ---- */
  const one = /^\/dashboard\/media\/(\d+)\/(usages\/)?$/.exec(path);
  if (one) {
    const id = Number(one[1]);
    const found = state.assets.find((a) => a.id === id);
    if (!found) return send(res, 404, { detail: "No MediaAsset matches the given query." });
    if (one[2] && m === "GET") return send(res, 200, usagesOf(state, id));
    if (m === "GET") return send(res, 200, withImage(found));
    if (m === "PATCH") {
      const { asset: changed, errors } = applyAsset(found, await readJson(req));
      if (errors) return send(res, 400, errors);
      state.assets = state.assets.map((a) => (a.id === id ? changed : a));
      return send(res, 200, withImage(changed));
    }
    if (m === "DELETE") {
      if (!can.can_delete) return send(res, 403, FORBIDDEN);
      const usages = usagesOf(state, id);
      if (usages.length) {
        return send(res, 409, { detail: `This file is used in ${usages.length} ${usages.length === 1 ? "place" : "places"}.`, usages });
      }
      state.assets = state.assets.filter((a) => a.id !== id);
      return send(res, 204);
    }
  }

  /* ---- Collections ---- */
  if (path === "/dashboard/collections/") {
    if (m === "GET") {
      return send(
        res,
        200,
        state.collections.map((c) => ({ ...c, asset_count: state.assets.filter((a) => a.collection === c.id).length })),
      );
    }
    if (m === "POST") {
      const name = String((await readJson(req)).name ?? "").trim();
      if (!name) return send(res, 400, { name: ["This field may not be blank."] });
      if (state.collections.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
        return send(res, 400, { name: ["collection with this name already exists."] });
      }
      const made = { id: state.next++, name, slug: name.toLowerCase().replace(/[^a-z0-9]+/g, "-") };
      state.collections.push(made);
      return send(res, 201, { ...made, asset_count: 0 });
    }
  }
  const col = /^\/dashboard\/collections\/(\d+)\/$/.exec(path);
  if (col) {
    const found = state.collections.find((c) => c.id === Number(col[1]));
    if (!found) return send(res, 404, { detail: "Not found." });
    if (m === "PATCH") {
      const name = String((await readJson(req)).name ?? "").trim();
      if (!name) return send(res, 400, { name: ["This field may not be blank."] });
      found.name = name;
      return send(res, 200, { ...found, asset_count: 0 });
    }
    if (m === "DELETE") {
      if (!can.can_delete) return send(res, 403, FORBIDDEN);
      state.collections = state.collections.filter((c) => c !== found);
      for (const a of state.assets) if (a.collection === found.id) a.collection = null;
      return send(res, 204);
    }
  }

  /* ---- Videos ---- */
  if (path === "/dashboard/videos/reorder/" && m === "POST") {
    const ids = (await readJson(req)).ids ?? [];
    ids.forEach((id, i) => {
      const v = state.videos.find((x) => x.id === Number(id));
      if (v) v.showreel_order = i;
    });
    return send(res, 204);
  }
  if (path === "/dashboard/videos/") {
    if (m === "GET") {
      const p = url.searchParams;
      const q = (p.get("search") ?? "").toLowerCase();
      let rows = state.videos.filter((v) => (p.get("is_showreel") !== "true" || v.is_showreel) && (!q || v.title.toLowerCase().includes(q)));
      rows =
        p.get("ordering") === "showreel_order"
          ? rows.sort((a, b) => a.showreel_order - b.showreel_order || a.id - b.id)
          : rows.sort((a, b) => b.created_at.localeCompare(a.created_at));
      return send(res, 200, { count: rows.length, next: null, previous: null, results: rows.map((v) => withPoster(state, v)) });
    }
    if (m === "POST") {
      const base = video(state.next++, "", "", { is_demo: false, created_at: new Date().toISOString() });
      const { video: made, errors } = applyVideo(state, base, await readJson(req));
      if (errors) return send(res, 400, errors);
      state.videos.push(made);
      return send(res, 201, withPoster(state, made));
    }
  }
  const vid = /^\/dashboard\/videos\/(\d+)\/$/.exec(path);
  if (vid) {
    const id = Number(vid[1]);
    const found = state.videos.find((v) => v.id === id);
    if (!found) return send(res, 404, { detail: "No Video matches the given query." });
    if (m === "GET") return send(res, 200, withPoster(state, found));
    if (m === "PATCH") {
      const { video: changed, errors } = applyVideo(state, found, await readJson(req));
      if (errors) return send(res, 400, errors);
      state.videos = state.videos.map((v) => (v.id === id ? changed : v));
      return send(res, 200, withPoster(state, changed));
    }
    if (m === "DELETE") {
      if (!can.can_delete) return send(res, 403, FORBIDDEN);
      state.videos = state.videos.filter((v) => v.id !== id);
      return send(res, 204);
    }
  }

  return send(res, 405, { detail: `Method "${m}" not allowed.` });
}
