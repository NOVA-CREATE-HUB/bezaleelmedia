// Mock endpoints for the Administrator screens: staff accounts
// (dashboard/users/) and the activity log (dashboard/activity/). Shapes,
// filters and guard errors follow apps/common/staff.py. Changes are kept per
// sign-in (per access token), so tests running side by side don't see each
// other's edits. Return false when the request isn't one of this area's.

const FORBIDDEN = { detail: "You do not have permission to perform this action." };
const SELF_GUARD = { non_field_errors: ["You can't remove your own administrator access."] };
const LAST_ADMIN = { non_field_errors: ["Bezaleel needs at least one active administrator."] };
const ROLES = ["editor", "publisher", "administrator"];

/** The e2e sign-ins (server.mjs USERS, ids 2 to 6) plus a few more staff. */
const STAFF = [
  { id: 4, name: "Yaw Boateng", email: "admin@e2e.test", role: "administrator", is_active: true, last_login: "2026-12-21T08:12:00Z", date_joined: "2025-03-02T10:00:00Z" },
  { id: 3, name: "Efua Owusu", email: "publisher@e2e.test", role: "publisher", is_active: true, last_login: "2026-12-20T16:40:00Z", date_joined: "2025-04-11T10:00:00Z" },
  { id: 2, name: "Kojo Asante", email: "editor@e2e.test", role: "editor", is_active: true, last_login: "2026-12-19T09:05:00Z", date_joined: "2025-06-20T10:00:00Z" },
  { id: 5, name: "Abena Darko", email: "stale@e2e.test", role: "editor", is_active: true, last_login: "2026-12-02T11:30:00Z", date_joined: "2026-01-15T10:00:00Z" },
  { id: 6, name: "Kwesi Appiah", email: "gone@e2e.test", role: "editor", is_active: true, last_login: "2026-11-28T14:00:00Z", date_joined: "2026-02-03T10:00:00Z" },
  // Mock-only stand-in for the last-admin guard. In the real backend the
  // guard fires when the target is the only active Administrator; with the
  // signed-in Administrator always active that can't be reached from one
  // session, so Esi answers as if she were the last one.
  { id: 7, name: "Esi Quaye", email: "esi@bezaleel.example", role: "administrator", is_active: true, last_login: "2026-12-18T07:50:00Z", date_joined: "2025-03-02T10:00:00Z", lastAdmin: true },
  { id: 8, name: "Kofi Mensah", email: "kofi@bezaleel.example", role: "publisher", is_active: false, last_login: "2026-08-14T12:20:00Z", date_joined: "2025-05-09T10:00:00Z" },
  { id: 9, name: "Akosua Frimpong", email: "akosua@bezaleel.example", role: "editor", is_active: true, last_login: null, date_joined: "2026-12-17T10:00:00Z" },
];

const ACTION_LABEL = {
  created: "Created",
  updated: "Updated",
  submitted: "Submitted for review",
  published: "Published",
  unpublished: "Unpublished",
  rejected: "Sent back to draft",
  deleted: "Deleted",
  exported: "Exported",
  logged_in: "Logged in",
  uploaded: "Uploaded",
  password_changed: "Changed password",
  messaged: "Sent a message",
  quoted: "Sent a quote",
};

const NAMES = Object.fromEntries(STAFF.map((u) => [u.id, u.name]));

/* [minutes ago, actor, action, type, id, label, note] */
const LOG = [
  [20, 4, "logged_in", "user", "4", "admin@e2e.test", ""],
  [55, 3, "published", "project", "1", "Wedding at Aburi Gardens", ""],
  [70, 2, "submitted", "project", "1", "Wedding at Aburi Gardens", ""],
  [95, 2, "updated", "project", "1", "Wedding at Aburi Gardens", ""],
  [130, 3, "quoted", "enquiry", "6", "BZL-2026-0006", "GHS 18,500.00"],
  [180, 3, "messaged", "enquiry", "6", "BZL-2026-0006", ""],
  [240, 2, "uploaded", "mediaasset", "12", "Aburi ceremony, wide shot", ""],
  [300, 4, "updated", "sitesettings", "1", "Site settings", ""],
  [60 * 20, 3, "updated", "homepage", "1", "Homepage", ""],
  [60 * 21, 3, "updated", "menu", "main", "Main menu", ""],
  [60 * 22, 2, "created", "service", "3", "Live streaming", ""],
  [60 * 23, 3, "rejected", "service", "3", "Live streaming", "Needs a price guide"],
  [60 * 26, 4, "published", "budgetrangeset", "2", "2027 price list", "Activated budget bands"],
  [60 * 27, 4, "created", "budgetrangeset", "2", "2027 price list", "Copied from 2026 price list"],
  [60 * 30, 4, "exported", "", "", "14 enquiries (xlsx)", ""],
  [60 * 44, 2, "updated", "enquiry", "4", "BZL-2026-0004", "Status: In progress"],
  [60 * 46, 3, "published", "testimonial", "2", "Ama Mensah, Christ Temple", ""],
  [60 * 47, null, "submitted", "testimonial", "2", "Ama Mensah, Christ Temple", "Customer review"],
  [60 * 50, 2, "created", "client", "5", "Christ Temple", ""],
  [60 * 70, 3, "unpublished", "page", "4", "Careers", ""],
  [60 * 72, 4, "deleted", "", "", "Old showreel 2023", ""],
  [60 * 75, 2, "uploaded", "video", "2", "Showreel 2026", ""],
  [60 * 96, 4, "created", "user", "9", "akosua@bezaleel.example", "Role: editor"],
  [60 * 98, 4, "password_changed", "user", "4", "admin@e2e.test", ""],
  [60 * 120, 3, "published", "post", "3", "Lighting a church wedding", ""],
  [60 * 122, 2, "created", "post", "3", "Lighting a church wedding", ""],
  [60 * 140, 2, "updated", "page", "1", "About", ""],
  [60 * 160, 3, "published", "page", "1", "About", ""],
  [60 * 200, 2, "uploaded", "mediaasset", "9", "Team portrait, studio", ""],
  [60 * 240, 4, "updated", "user", "8", "kofi@bezaleel.example", "Role: publisher"],
  [60 * 300, 3, "logged_in", "user", "3", "publisher@e2e.test", ""],
  [60 * 330, 2, "updated", "project", "2", "MTN brand film", ""],
  [60 * 360, 3, "published", "project", "2", "MTN brand film", ""],
  [60 * 400, 2, "created", "project", "2", "MTN brand film", ""],
  [60 * 430, 3, "messaged", "enquiry", "2", "BZL-2026-0002", ""],
  [60 * 460, 4, "exported", "", "", "Analytics overview 2026-11-01–2026-11-30", ""],
  [60 * 500, 2, "logged_in", "user", "2", "editor@e2e.test", ""],
  [60 * 540, 3, "updated", "menu", "footer", "Footer menu", ""],
  [60 * 600, 4, "updated", "user", "7", "esi@bezaleel.example", "Role: administrator"],
  [60 * 700, 2, "created", "testimonial", "3", "Kwame Ofori, Stanbic", ""],
];

/** Fixed to a moment near the suite's date, so "Today" and the date filter tests stay steady. */
const BASE = Date.parse("2026-12-21T09:00:00Z");

function seedActivity() {
  return LOG.map(([mins, actor, action, type, id, label, note], i) => ({
    id: LOG.length - i,
    actor,
    actor_name: actor ? NAMES[actor] : "System",
    action,
    action_label: ACTION_LABEL[action],
    object_type: type,
    object_id: id,
    object_label: label,
    note,
    created_at: new Date(BASE - mins * 60_000).toISOString().replace(".000Z", "Z"),
  }));
}

const STATE = new Map();
const copy = (v) => JSON.parse(JSON.stringify(v));

function stateFor(token) {
  if (!STATE.has(token)) STATE.set(token, { users: copy(STAFF), activity: seedActivity(), nextUser: 100, nextLog: 1000 });
  return STATE.get(token);
}

const publicUser = ({ lastAdmin, ...u }) => {
  void lastAdmin;
  return u;
};

function paginate(rows, url, path) {
  const size = Math.min(200, Math.max(1, Number(url.searchParams.get("page_size")) || 25));
  const page = Math.max(1, Number(url.searchParams.get("page")) || 1);
  const pages = Math.max(1, Math.ceil(rows.length / size));
  if (page > pages) return null;
  const link = (n) => `http://mock/api/v1${path}?page=${n}&page_size=${size}`;
  return {
    count: rows.length,
    next: page < pages ? link(page + 1) : null,
    previous: page > 1 ? link(page - 1) : null,
    results: rows.slice((page - 1) * size, page * size),
  };
}

function logFor(s, user, action, target) {
  s.activity.unshift({
    id: s.nextLog++,
    actor: user.id,
    actor_name: user.name,
    action,
    action_label: ACTION_LABEL[action],
    object_type: "user",
    object_id: String(target.id),
    object_label: target.email,
    note: `Role: ${target.role}`,
    created_at: new Date().toISOString(),
  });
}

export default async function admin(ctx) {
  const { req, res, path, url, user, send, readJson, USERS } = ctx;
  const users = path === "/dashboard/users/" || /^\/dashboard\/users\/\d+\//.test(path);
  const activity = path === "/dashboard/activity/";
  if (!users && !activity) return false;
  if (!user) return send(res, 401, { detail: "Given token not valid for any token type" });
  if (user.role === "customer") return send(res, 403, { detail: "This area is for Bezaleel staff only." });

  const access = (req.headers.authorization ?? "").replace(/^Bearer\s+/i, "");
  const s = stateFor(access);
  const method = req.method;

  if (activity) {
    if (!user.permissions.can_view_activity) return send(res, 403, FORBIDDEN);
    if (method !== "GET") return send(res, 405, { detail: `Method "${method}" not allowed.` });
    const p = url.searchParams;
    const q = (p.get("search") ?? "").toLowerCase();
    const since = p.get("since") ? Date.parse(p.get("since")) : null;
    const until = p.get("until") ? Date.parse(p.get("until")) : null;
    const rows = s.activity.filter(
      (a) =>
        (!q || `${a.object_label} ${a.note}`.toLowerCase().includes(q)) &&
        (!p.get("actor") || String(a.actor) === p.get("actor")) &&
        (!p.get("action") || a.action === p.get("action")) &&
        (!p.get("type") || a.object_type === p.get("type")) &&
        (since === null || Date.parse(a.created_at) >= since) &&
        (until === null || Date.parse(a.created_at) < until),
    );
    const page = paginate(rows, url, path);
    return page ? send(res, 200, page) : send(res, 404, { detail: "Invalid page." });
  }

  if (!user.permissions.can_manage_users) return send(res, 403, FORBIDDEN);

  if (path === "/dashboard/users/") {
    if (method === "GET") {
      const p = url.searchParams;
      const q = (p.get("search") ?? "").toLowerCase();
      const rows = s.users
        .filter(
          (u) =>
            (!q || `${u.name} ${u.email}`.toLowerCase().includes(q)) &&
            (!p.get("role") || u.role === p.get("role")) &&
            (!p.get("is_active") || String(u.is_active) === p.get("is_active")),
        )
        .sort((a, b) => a.name.localeCompare(b.name) || a.email.localeCompare(b.email))
        .map(publicUser);
      const page = paginate(rows, url, path);
      return page ? send(res, 200, page) : send(res, 404, { detail: "Invalid page." });
    }
    if (method === "POST") {
      const body = await readJson(req);
      const errors = {};
      const email = String(body.email ?? "").trim().toLowerCase();
      if (!email) errors.email = ["This field is required."];
      else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = ["Enter a valid email address."];
      else if (s.users.some((u) => u.email === email) || USERS.some((u) => u.email === email)) {
        errors.email = ["Someone already uses this email."];
      }
      if (body.role === undefined) errors.role = ["This field is required."];
      else if (!ROLES.includes(body.role)) errors.role = [`"${body.role}" is not a valid choice.`];
      if (String(body.name ?? "").length > 150) errors.name = ["Ensure this field has no more than 150 characters."];
      if (Object.keys(errors).length) return send(res, 400, errors);
      const created = {
        id: s.nextUser++,
        name: String(body.name ?? "").trim(),
        email,
        role: body.role,
        is_active: body.is_active !== false,
        last_login: null,
        date_joined: new Date().toISOString(),
      };
      s.users.push(created);
      logFor(s, user, "created", created);
      return send(res, 201, publicUser(created));
    }
    return send(res, 405, { detail: `Method "${method}" not allowed.` });
  }

  const m = /^\/dashboard\/users\/(\d+)\/(send-password-link\/)?$/.exec(path);
  const target = m ? s.users.find((u) => u.id === Number(m[1])) : undefined;
  if (!target) return send(res, 404, { detail: "No User matches the given query." });

  if (m[2]) {
    return method === "POST" ? send(res, 204) : send(res, 405, { detail: `Method "${method}" not allowed.` });
  }
  if (method === "GET") return send(res, 200, publicUser(target));
  if (method !== "PATCH") return send(res, 405, { detail: `Method "${method}" not allowed.` });

  const body = await readJson(req);
  if (body.role !== undefined && !ROLES.includes(body.role)) return send(res, 400, { role: [`"${body.role}" is not a valid choice.`] });
  const demoting = body.role !== undefined && body.role !== "administrator";
  const deactivating = body.is_active === false;
  if (target.id === user.id && (demoting || deactivating)) return send(res, 400, SELF_GUARD);
  if (target.role === "administrator" && (demoting || deactivating)) {
    const others = s.users.filter((u) => u.is_active && u.role === "administrator" && u.id !== target.id);
    if (target.lastAdmin || !others.length) return send(res, 400, LAST_ADMIN);
  }
  if (body.role !== undefined) target.role = body.role;
  if (typeof body.is_active === "boolean") target.is_active = body.is_active;
  if (typeof body.name === "string") target.name = body.name.trim();
  logFor(s, user, "updated", target);
  return send(res, 200, publicUser(target));
}
