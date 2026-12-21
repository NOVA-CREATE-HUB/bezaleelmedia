// Mock endpoints for the site screens: settings, homepage, menus, budget
// bands, customers, and the conversation on an enquiry (messages, quotes,
// files). Shapes follow the backend (apps/common/site_views.py,
// apps/enquiries/dashboard.py, apps/customers/dashboard.py) and its role
// rules. Changes are kept per sign-in (per access token), like the inbox,
// so tests running side by side don't see each other's edits.
// Return false when the request isn't one of this area's.

const FORBIDDEN = { detail: "Your role doesn't allow this action." };

/** The same settings the overview tests read (server.mjs SETTINGS), with the rest of the fields. */
const SETTINGS = {
  id: 1,
  site_name: "Bezaleel Media Production",
  tagline: "Stories made with a craftsman's hand.",
  contact_email: "hello@bezaleel.example",
  contact_phone: "+233 24 000 0000",
  whatsapp_number: "",
  address: "East Legon, Accra",
  map_url: "",
  booking_intro: "Tell us about your project and we'll reply within one working day.",
  enquiry_notification_emails: "studio@bezaleel.example",
  instagram_url: "https://instagram.com/bezaleelmedia",
  youtube_url: "",
  facebook_url: "",
  x_url: "",
  tiktok_url: "",
  linkedin_url: "",
  vimeo_url: "",
  default_seo_title: "Bezaleel Media Production",
  default_seo_description: "Film, photography and live streaming from Accra.",
  logo: null,
  logo_dark: null,
  favicon: null,
  default_share_image: null,
  images: { logo: null, logo_dark: null, favicon: null, default_share_image: null },
  updated_at: "2026-12-18T09:00:00Z",
};

const HOME = {
  id: 1,
  hero_heading: "Stories told with light and motion",
  hero_subheading: "Weddings, campaigns, documentaries and live broadcasts from Accra.",
  hero_video: null,
  hero_poster: null,
  hero_poster_image: null,
  hero_cta_label: "Book a project",
  hero_cta_url: "/book",
  hero_secondary_cta_label: "See our work",
  hero_secondary_cta_url: "/portfolio",
  services_heading: "What we make",
  services_intro: "",
  work_heading: "Selected work",
  work_intro: "",
  clients_heading: "Trusted by",
  testimonials_heading: "In their words",
  journal_heading: "From the journal",
  booking_cta_heading: "Have a story to tell?",
  booking_cta_text: "Tell us about it and we'll come back within a day.",
  seo: { title: "", description: "", share_image: null },
  updated_at: "2026-12-19T10:00:00Z",
  updated_by_name: "Efua Owusu",
};

const MENUS = [
  {
    location: "footer",
    name: "Footer menu",
    items: [
      { id: 21, label: "Contact", page: null, url: "/contact", href: "/contact", open_in_new_tab: false, children: [] },
      { id: 22, label: "Journal", page: null, url: "/journal", href: "/journal", open_in_new_tab: false, children: [] },
    ],
  },
  {
    location: "main",
    name: "Main menu",
    items: [
      { id: 11, label: "Work", page: null, url: "/portfolio", href: "/portfolio", open_in_new_tab: false, children: [] },
      {
        id: 12,
        label: "Services",
        page: null,
        url: "/services",
        href: "/services",
        open_in_new_tab: false,
        children: [{ id: 13, label: "Live streaming", page: null, url: "/services/live-streaming", href: "/services/live-streaming", open_in_new_tab: false, children: [] }],
      },
      { id: 14, label: "About", page: null, url: "/about", href: "/about", open_in_new_tab: false, children: [] },
    ],
  },
];

const band = (id, label, min_amount, max_amount, order) => ({ id, label, min_amount, max_amount, order, is_active: true });
const BAND_SETS = [
  {
    id: 1,
    name: "2026 price list",
    currency: "GHS",
    effective_from: "2026-01-01",
    notes: "",
    is_active: true,
    ranges: [
      band(1, "Under GH₵ 5,000", null, "5000.00", 0),
      band(2, "GH₵ 5,000 – 10,000", "5000.00", "10000.00", 1),
      band(3, "GH₵ 10,000 – 25,000", "10000.00", "25000.00", 2),
      band(4, "Over GH₵ 25,000", "25000.00", null, 3),
    ],
    enquiry_count: 4,
    created_at: "2026-01-01T09:00:00Z",
    updated_at: "2026-01-01T09:00:00Z",
  },
];

const CUSTOMERS = [
  {
    id: 1,
    name: "Ama Mensah",
    email: "customer@e2e.test",
    phone: "0241112222",
    organisation: "Christ Temple",
    email_verified: true,
    is_active: true,
    bookings: 1,
    last_booking_at: "2026-12-21T10:20:00Z",
    date_joined: "2026-12-01T12:00:00Z",
  },
  {
    id: 7,
    name: "Nana Yaa Asantewaa",
    email: "nanayaa@example.com",
    phone: "0509876543",
    organisation: "",
    email_verified: false,
    is_active: true,
    bookings: 1,
    last_booking_at: "2026-12-10T08:30:00Z",
    date_joined: "2026-12-10T08:31:00Z",
  },
];

/** Enquiries made from an account (server.mjs ENQUIRIES ids): id -> customer id. */
const ACCOUNT_ENQUIRIES = { 6: 1, 2: 7 };

const MESSAGES = {
  6: [
    { id: 1, body: "Hello, can you also send the stream to our church's website?", from_customer: true, author_name: "Akosua Frimpong", is_internal: false, created_at: "2026-12-21T10:25:00Z" },
    { id: 2, body: "Check with Yaw whether the second camera is free that Sunday.", from_customer: false, author_name: "Kojo", is_internal: true, created_at: "2026-12-21T11:00:00Z" },
  ],
};
const QUOTES = {
  2: [
    {
      id: 1,
      amount: "18500.00",
      currency: "GHS",
      description: "Two-camera livestream to YouTube and Facebook, with on-site crew of three.",
      document_url: "",
      valid_until: "2027-01-31",
      status: "sent",
      status_label: "Sent",
      is_expired: false,
      customer_note: "",
      responded_at: null,
      created_at: "2026-12-11T09:00:00Z",
    },
  ],
};
const FILES = {
  6: [
    { id: 1, original_name: "anniversary-order-of-service.pdf", size: 482133, mime_type: "application/pdf", note: "Running order", url: "http://localhost/files/order.pdf", created_at: "2026-12-21T10:30:00Z" },
  ],
};

/** Per access token: a copy of the data this sign-in has changed. */
const STATE = new Map();
const copy = (value) => JSON.parse(JSON.stringify(value));
function stateFor(token) {
  if (!STATE.has(token)) {
    STATE.set(token, {
      settings: copy(SETTINGS),
      home: copy(HOME),
      menus: copy(MENUS),
      bands: copy(BAND_SETS),
      messages: copy(MESSAGES),
      quotes: copy(QUOTES),
      nextId: 100,
    });
  }
  return STATE.get(token);
}

const URL_RE = /^https?:\/\/\S+$/;
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const today = () => new Date().toISOString().slice(0, 10);

function checkSettings(body) {
  const errors = {};
  for (const [key, value] of Object.entries(body)) {
    if (key.endsWith("_url") && value && !URL_RE.test(String(value))) errors[key] = ["Enter a valid URL."];
  }
  if (body.contact_email && !EMAIL_RE.test(String(body.contact_email))) errors.contact_email = ["Enter a valid email address."];
  if (body.site_name !== undefined && !String(body.site_name).trim()) errors.site_name = ["This field may not be blank."];
  if (String(body.default_seo_title ?? "").length > 70) errors.default_seo_title = ["Ensure this field has no more than 70 characters."];
  if (String(body.default_seo_description ?? "").length > 160) {
    errors.default_seo_description = ["Ensure this field has no more than 160 characters."];
  }
  for (const email of String(body.enquiry_notification_emails ?? "").split(",").map((e) => e.trim()).filter(Boolean)) {
    if (!EMAIL_RE.test(email)) errors.enquiry_notification_emails = [`'${email}' isn't a valid email address.`];
  }
  return errors;
}

function checkMenu(items, depth = 0) {
  const errors = items.map(() => ({}));
  let bad = false;
  items.forEach((item, i) => {
    const hasPage = Boolean(item.page);
    const url = String(item.url ?? "").trim();
    if (!String(item.label ?? "").trim()) {
      errors[i].label = ["This field may not be blank."];
      bad = true;
    } else if (hasPage === Boolean(url)) {
      errors[i].non_field_errors = [`'${item.label}' needs either a page or a URL (not both).`];
      bad = true;
    } else if (url && !/^(\/|https?:\/\/|mailto:|tel:)/.test(url)) {
      errors[i].non_field_errors = [`'${item.label}': links start with /, https://, mailto: or tel:.`];
      bad = true;
    }
    if (depth === 1 && item.children?.length) {
      bad = true;
      errors[i].non_field_errors = ["Menus can only be two levels deep."];
    }
  });
  if (bad) return errors;
  for (const item of items) {
    const nested = depth === 0 && item.children?.length ? checkMenu(item.children, 1) : null;
    if (nested) {
      const flat = nested.find((e) => e.non_field_errors?.[0] === "Menus can only be two levels deep.");
      return flat ? { non_field_errors: ["Menus can only be two levels deep."] } : nested;
    }
  }
  return null;
}

function bandsErrors(ranges) {
  const errors = ranges.map((r) => {
    const lo = r.min_amount === null || r.min_amount === "" ? null : Number(r.min_amount);
    const hi = r.max_amount === null || r.max_amount === "" ? null : Number(r.max_amount);
    if (lo !== null && hi !== null && lo >= hi) return { non_field_errors: ["The maximum must be more than the minimum."] };
    return {};
  });
  return errors.some((e) => e.non_field_errors) ? { ranges: errors } : null;
}

const money = (n) => `GH₵ ${Number(n).toLocaleString("en-GB", { maximumFractionDigits: 0 })}`;
function autoLabel(lo, hi) {
  if (lo === null && hi !== null) return `Under ${money(hi)}`;
  if (hi === null && lo !== null) return `Over ${money(lo)}`;
  if (lo !== null && hi !== null) return `${money(lo)} – ${Number(hi).toLocaleString("en-GB")}`;
  return "Not sure yet";
}

/** Server.mjs's enquiries replies, adjusted so some enquiries come from client accounts. */
function markAccounts(res, mode) {
  const end = res.end.bind(res);
  res.end = (chunk, ...rest) => {
    try {
      const body = JSON.parse(String(chunk));
      const mark = (e) => ({ ...e, customer: ACCOUNT_ENQUIRIES[e.id] ?? null, has_account: e.id in ACCOUNT_ENQUIRIES });
      if (mode === "detail" && body && typeof body.id === "number") chunk = JSON.stringify(mark(body));
      if (mode === "accounts" && Array.isArray(body?.results)) {
        const results = body.results.filter((e) => e.id in ACCOUNT_ENQUIRIES).map(mark);
        chunk = JSON.stringify({ ...body, count: results.length, results });
      }
    } catch {
      // Not JSON: pass it on as it is.
    }
    return end(chunk, ...rest);
  };
}

export default async function site(ctx) {
  const { req, res, path, url, user, send, readJson, token } = ctx;
  void token;
  const known =
    path === "/dashboard/settings/" ||
    path.startsWith("/dashboard/home/") ||
    path.startsWith("/dashboard/menus/") ||
    path.startsWith("/dashboard/budget-bands/") ||
    path === "/dashboard/customers/" ||
    /^\/dashboard\/enquiries\//.test(path);
  if (!known) return false;
  if (!user) return send(res, 401, { detail: "Given token not valid for any token type" });
  if (user.role === "customer") return send(res, 403, { detail: "This area is for Bezaleel staff only." });

  const access = (req.headers.authorization ?? "").replace(/^Bearer\s+/i, "");
  const s = stateFor(access);
  const can = user.permissions;
  const method = req.method;

  /* Enquiries: leave the inbox to server.mjs, but mark account bookings. */
  if (method === "GET" && /^\/dashboard\/enquiries\/\d+\/$/.test(path)) {
    markAccounts(res, "detail");
    return false;
  }
  if (method === "GET" && path === "/dashboard/enquiries/" && url.searchParams.get("has_account") === "true") {
    markAccounts(res, "accounts");
    return false;
  }
  const thread = /^\/dashboard\/enquiries\/(\d+)\/(messages|quotes|files)\/(?:(\d+)\/withdraw\/)?$/.exec(path);
  if (thread) {
    const id = Number(thread[1]);
    if (id < 1 || id > 6) return send(res, 404, { detail: "No Enquiry matches the given query." });
    if (thread[2] === "files") return method === "GET" ? send(res, 200, FILES[id] ?? []) : send(res, 405, { detail: "Method not allowed." });
    if (thread[2] === "messages") {
      if (method === "GET") return send(res, 200, s.messages[id] ?? []);
      if (method !== "POST") return send(res, 405, { detail: "Method not allowed." });
      const body = await readJson(req);
      const text = String(body.body ?? "").trim();
      if (!text) return send(res, 400, { body: ["This field may not be blank."] });
      const message = {
        id: s.nextId++,
        body: text,
        from_customer: false,
        author_name: user.name.split(" ")[0],
        is_internal: Boolean(body.is_internal),
        created_at: new Date().toISOString(),
      };
      (s.messages[id] ??= []).push(message);
      return send(res, 201, message);
    }
    // Quotes.
    if (thread[3]) {
      if (method !== "POST") return send(res, 405, { detail: "Method not allowed." });
      if (!can.can_publish) return send(res, 403, FORBIDDEN);
      const quote = (s.quotes[id] ?? []).find((q) => q.id === Number(thread[3]));
      if (!quote) return send(res, 404, { detail: "Not found." });
      if (quote.status !== "sent") return send(res, 400, { non_field_errors: ["Only open quotes can be withdrawn."] });
      quote.status = "withdrawn";
      quote.status_label = "Withdrawn";
      return send(res, 200, quote);
    }
    if (method === "GET") return send(res, 200, s.quotes[id] ?? []);
    if (method !== "POST") return send(res, 405, { detail: "Method not allowed." });
    if (!can.can_publish) return send(res, 403, { detail: "Only a Publisher can send quotes." });
    const body = await readJson(req);
    const errors = {};
    const amount = Number(body.amount);
    if (body.amount === null || body.amount === undefined || body.amount === "" || Number.isNaN(amount)) errors.amount = ["A valid number is required."];
    else if (amount <= 0) errors.amount = ["Enter an amount above zero."];
    if (!String(body.description ?? "").trim()) errors.description = ["This field may not be blank."];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(body.valid_until ?? ""))) errors.valid_until = ["Date has wrong format. Use one of these formats instead: YYYY-MM-DD."];
    else if (body.valid_until < today()) errors.valid_until = ["The quote must be valid until today or later."];
    if (Object.keys(errors).length) return send(res, 400, errors);
    const quote = {
      id: s.nextId++,
      amount: amount.toFixed(2),
      currency: "GHS",
      description: String(body.description).trim(),
      document_url: "",
      valid_until: body.valid_until,
      status: "sent",
      status_label: "Sent",
      is_expired: false,
      customer_note: "",
      responded_at: null,
      created_at: new Date().toISOString(),
    };
    (s.quotes[id] ??= []).unshift(quote);
    return send(res, 201, quote);
  }
  if (path.startsWith("/dashboard/enquiries/")) return false;

  /* Settings: Administrators only. */
  if (path === "/dashboard/settings/") {
    if (!can.can_manage_settings) return send(res, 403, FORBIDDEN);
    if (method === "GET") return send(res, 200, s.settings);
    if (method !== "PATCH" && method !== "PUT") return send(res, 405, { detail: "Method not allowed." });
    const body = await readJson(req);
    const errors = checkSettings(body);
    if (Object.keys(errors).length) return send(res, 400, errors);
    Object.assign(s.settings, body, { updated_at: new Date().toISOString() });
    return send(res, 200, s.settings);
  }

  /* Homepage: every role reads, Publishers save. */
  if (path === "/dashboard/home/preview-link/") {
    if (method !== "POST") return send(res, 405, { detail: "Method not allowed." });
    return send(res, 200, {
      url: "http://localhost:5173/preview?content_type=common.homepage&token=mock-home",
      token: "mock-home",
      expires_at: new Date(Date.now() + 3600_000).toISOString(),
    });
  }
  if (path === "/dashboard/home/") {
    if (method === "GET") return send(res, 200, s.home);
    if (method !== "PATCH" && method !== "PUT") return send(res, 405, { detail: "Method not allowed." });
    if (!can.can_edit_home) return send(res, 403, { detail: "Only a Publisher can change the homepage." });
    const body = await readJson(req);
    if (body.hero_heading !== undefined && !String(body.hero_heading).trim()) {
      return send(res, 400, { hero_heading: ["This field may not be blank."] });
    }
    const { seo, ...rest } = body;
    Object.assign(s.home, rest, { updated_at: new Date().toISOString(), updated_by_name: user.name });
    if (seo) s.home.seo = { ...s.home.seo, ...seo };
    return send(res, 200, s.home);
  }

  /* Menus: every role reads, Publishers replace a whole menu. */
  if (path === "/dashboard/menus/" && method === "GET") return send(res, 200, s.menus);
  const menu = /^\/dashboard\/menus\/([^/]+)\/$/.exec(path);
  if (menu) {
    if (method !== "PUT") return send(res, 405, { detail: "Method not allowed." });
    if (!can.can_manage_menus) return send(res, 403, FORBIDDEN);
    const target = s.menus.find((m) => m.location === menu[1]);
    if (!target) return send(res, 400, { location: ["Choose the main or footer menu."] });
    const items = await readJson(req);
    if (!Array.isArray(items)) return send(res, 400, { non_field_errors: ['Expected a list of items but got type "dict".'] });
    const errors = checkMenu(items);
    if (errors) return send(res, 400, errors);
    const node = (item, depth) => ({
      id: s.nextId++,
      label: String(item.label).trim(),
      page: item.page ?? null,
      url: item.page ? "" : String(item.url ?? "").trim(),
      href: item.page ? `/page-${item.page}` : String(item.url ?? "").trim(),
      open_in_new_tab: Boolean(item.open_in_new_tab),
      children: depth === 0 ? (item.children ?? []).map((c) => node(c, 1)) : [],
    });
    target.items = items.map((i) => node(i, 0));
    return send(res, 200, target);
  }

  /* Budget bands: everyone reads, Administrators change them. */
  if (path.startsWith("/dashboard/budget-bands/")) {
    const one = /^\/dashboard\/budget-bands\/(\d+)\/(?:(activate|duplicate)\/)?$/.exec(path);
    if (path === "/dashboard/budget-bands/" && method === "GET") return send(res, 200, s.bands);
    if (method !== "GET" && !can.can_manage_settings) return send(res, 403, FORBIDDEN);
    if (path === "/dashboard/budget-bands/" && method === "POST") {
      const body = await readJson(req);
      if (!String(body.name ?? "").trim()) return send(res, 400, { name: ["This field may not be blank."] });
      const set = {
        id: s.nextId++,
        name: String(body.name).trim(),
        currency: "GHS",
        effective_from: null,
        notes: "",
        is_active: false,
        ranges: [],
        enquiry_count: 0,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      s.bands.push(set);
      return send(res, 201, set);
    }
    const set = one && s.bands.find((b) => b.id === Number(one[1]));
    if (!set) return send(res, 404, { detail: "Not found." });
    const touch = () => (set.updated_at = new Date().toISOString());
    if (one[2] === "activate" && method === "POST") {
      if (!set.ranges.some((r) => r.is_active)) return send(res, 400, { non_field_errors: ["Add at least one band first."] });
      for (const b of s.bands) b.is_active = b === set;
      touch();
      return send(res, 200, set);
    }
    if (one[2] === "duplicate" && method === "POST") {
      const body = await readJson(req);
      if (!String(body.name ?? "").trim()) return send(res, 400, { name: ["This field may not be blank."] });
      const dup = {
        ...copy(set),
        id: s.nextId++,
        name: String(body.name).trim(),
        is_active: false,
        enquiry_count: 0,
        ranges: set.ranges.map((r) => ({ ...r, id: s.nextId++ })),
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      s.bands.push(dup);
      return send(res, 201, dup);
    }
    if (one[2]) return send(res, 405, { detail: "Method not allowed." });
    if (method === "GET") return send(res, 200, set);
    if (method === "PATCH") {
      const body = await readJson(req);
      if (body.name !== undefined && !String(body.name).trim()) return send(res, 400, { name: ["This field may not be blank."] });
      if (Array.isArray(body.ranges)) {
        const problems = bandsErrors(body.ranges);
        if (problems) return send(res, 400, problems);
        set.ranges = body.ranges.map((r, i) => {
          const lo = r.min_amount === null || r.min_amount === "" ? null : Number(r.min_amount);
          const hi = r.max_amount === null || r.max_amount === "" ? null : Number(r.max_amount);
          return {
            id: r.id ?? s.nextId++,
            label: String(r.label ?? "").trim() || autoLabel(lo, hi),
            min_amount: lo === null ? null : lo.toFixed(2),
            max_amount: hi === null ? null : hi.toFixed(2),
            order: i,
            is_active: r.is_active !== false,
          };
        });
      }
      for (const key of ["name", "effective_from", "notes"]) if (body[key] !== undefined) set[key] = body[key];
      touch();
      return send(res, 200, set);
    }
    if (method === "DELETE") {
      if (set.is_active) return send(res, 400, { non_field_errors: ["Activate another version first."] });
      if (set.enquiry_count) return send(res, 400, { non_field_errors: ["Enquiries use this version, so it's kept for the record."] });
      s.bands = s.bands.filter((b) => b !== set);
      return send(res, 204);
    }
    return send(res, 405, { detail: "Method not allowed." });
  }

  /* Customers: Publishers and Administrators. */
  if (path === "/dashboard/customers/" && method === "GET") {
    if (!can.can_manage_customers) return send(res, 403, FORBIDDEN);
    const q = (url.searchParams.get("search") ?? "").toLowerCase();
    const rows = CUSTOMERS.filter((c) => !q || `${c.name} ${c.email} ${c.organisation}`.toLowerCase().includes(q));
    return send(res, 200, { count: rows.length, next: null, previous: null, results: rows });
  }
  return false;
}
