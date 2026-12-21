// Mock endpoints for the client portal (/account/...), in the shapes of the
// backend's customer serializers (apps/customers/serializers.py). The login
// itself is in server.mjs; everything else for clients is here.
//
// Changes are kept per sign-in (per access token), so tests running side by
// side don't see each other's messages, quotes or files.

const TIMELINE = [
  ["new", "Received"],
  ["in_progress", "In progress"],
  ["quoted", "Quoted"],
  ["booked", "Booked"],
  ["completed", "Completed"],
];
const STATUS_LABEL = { new: "New", in_progress: "In progress", quoted: "Quoted", booked: "Booked", completed: "Completed", closed: "Closed" };

const timeline = (status) => {
  const index = ["closed", "spam"].includes(status) ? -1 : TIMELINE.findIndex(([k]) => k === status);
  return TIMELINE.map(([key, label], i) => ({ status: key, label, reached: i <= index, current: i === index }));
};

/** customer@e2e.test's two bookings, as in the portal plan (M5C.11). */
function seed() {
  return [
    {
      reference: "BZL-2026-0041",
      kind: "booking",
      kind_label: "Booking",
      service: { slug: "live-streaming", title: "Live streaming" },
      status: "quoted",
      preferred_date: "2027-01-16",
      location: "Accra International Conference Centre",
      budget_label: "GH₵ 5,000 to 10,000",
      created_at: "2026-12-14T10:20:00Z",
      updated_at: "2026-12-19T15:00:00Z",
      contact_name: "Efua Owusu",
      description: "We'd like our end-of-year conference streamed to YouTube, with two cameras and lower thirds for each speaker.",
      messages: [
        { id: 1, body: "Hello Ama, thanks for your booking. Do you need the stream on Facebook as well as YouTube?", from_customer: false, author_name: "Efua", created_at: "2026-12-15T09:05:00Z" },
        { id: 2, body: "YouTube only, thank you. We'll share the link with our members.", from_customer: true, author_name: "You", created_at: "2026-12-15T11:40:00Z" },
      ],
      quotes: [
        {
          id: 7,
          amount: "7800.00",
          currency: "GHS",
          description: "Two-camera live stream, vision mixing, lower thirds and a full recording delivered the next day.",
          document_url: "",
          valid_until: "2027-01-10",
          status: "sent",
          status_label: "Sent",
          is_expired: false,
          customer_note: "",
          responded_at: null,
          created_at: "2026-12-19T15:00:00Z",
        },
      ],
      files: [
        { id: 3, original_name: "run-of-show.pdf", size: 184320, mime_type: "application/pdf", note: "Speaker order", url: "", created_at: "2026-12-15T11:42:00Z" },
      ],
      review: null,
    },
    {
      reference: "BZL-2026-0012",
      kind: "booking",
      kind_label: "Booking",
      service: { slug: "photography", title: "Photography" },
      status: "completed",
      preferred_date: "2026-10-03",
      location: "Kumasi",
      budget_label: "GH₵ 2,000 to 5,000",
      created_at: "2026-09-02T08:00:00Z",
      updated_at: "2026-10-20T12:00:00Z",
      contact_name: "Kojo Asante",
      description: "Family portraits for my parents' 40th anniversary.",
      messages: [],
      quotes: [
        {
          id: 2,
          amount: "3200.00",
          currency: "GHS",
          description: "Half-day family portrait session with 40 edited photos.",
          document_url: "",
          valid_until: "2026-09-20",
          status: "accepted",
          status_label: "Accepted",
          is_expired: true,
          customer_note: "",
          responded_at: "2026-09-05T10:00:00Z",
          created_at: "2026-09-04T10:00:00Z",
        },
      ],
      files: [],
      review: null,
    },
  ];
}

/** Each sign-in's own copy of the account and its bookings. */
const STATE = new Map();
let nextId = 100;

function stateFor(token, user) {
  let state = STATE.get(token);
  if (!state) {
    state = {
      me: { id: user.id, name: user.name, email: user.email, role: "customer", phone: "0241234567", organisation: "", marketing_consent: false, email_verified: true },
      bookings: seed(),
    };
    STATE.set(token, state);
  }
  return state;
}

const SUMMARY_KEYS = ["reference", "kind", "kind_label", "service", "status", "preferred_date", "location", "budget_label", "created_at", "updated_at", "contact_name"];
const summary = (b) => ({
  ...Object.fromEntries(SUMMARY_KEYS.map((k) => [k, b[k]])),
  status_label: STATUS_LABEL[b.status] ?? b.status,
});
const detail = (b) => ({
  ...summary(b),
  description: b.description,
  timeline: timeline(b.status),
  messages: b.messages,
  quotes: b.quotes.filter((q) => q.status !== "withdrawn"),
  files: b.files,
  review: b.review,
  can_review: b.status === "completed" && !b.review,
});

const WEAK = (password) => {
  const problems = [];
  if (String(password ?? "").length < 8) problems.push("This password is too short. It must contain at least 8 characters.");
  if (/^\d+$/.test(String(password ?? ""))) problems.push("This password is entirely numeric.");
  return problems;
};

/** Just enough multipart reading for a mock: the uploaded file's name and size. */
async function readUpload(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks);
  const text = raw.toString("latin1");
  const name = /filename="([^"]*)"/.exec(text)?.[1] ?? "";
  const type = /Content-Type: ([^\r\n]+)/i.exec(text.slice(text.indexOf("filename=")))?.[1] ?? "";
  const note = /name="note"\r\n\r\n([^\r]*)/.exec(text)?.[1] ?? "";
  return { name, type, size: Math.max(0, raw.length - 400), note };
}

export default async function portal(ctx) {
  const { req, res, path, send, readJson, user, PASSWORD, token, userFromToken } = ctx;
  if (!path.startsWith("/account/")) return false;
  const method = req.method;

  // Public account endpoints.
  if (method === "POST" && path === "/account/auth/refresh/") {
    const who = userFromToken((await readJson(req)).refresh, "refresh");
    if (!who || who.role !== "customer") return send(res, 401, { detail: "Token is invalid or expired" });
    return send(res, 200, { access: token("access", who), refresh: token("refresh", who) });
  }
  if (method === "POST" && path === "/account/auth/logout/") return send(res, 204);
  if (method === "POST" && path === "/account/register/") {
    const body = await readJson(req);
    const errors = {};
    if (!String(body.name ?? "").trim()) errors.name = ["This field may not be blank."];
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(body.email ?? ""))) errors.email = ["Enter a valid email address."];
    const weak = WEAK(body.password);
    if (weak.length) errors.password = weak;
    if (Object.keys(errors).length) return send(res, 400, errors);
    return send(res, 201, { detail: "Thanks! Check your email to confirm your address and finish setting up your account." });
  }
  if (method === "POST" && path === "/account/verify-email/") {
    const { token: code } = await readJson(req);
    if (code === "good-token") return send(res, 200, { detail: "Your email is confirmed.", linked_bookings: 2 });
    return send(res, 400, { token: ["This link has expired. Sign in and ask for a new one."] });
  }
  if (method === "POST" && path === "/account/password-reset/") {
    return send(res, 200, { detail: "If an account uses that email, we've sent a link to reset the password." });
  }
  if (method === "POST" && path === "/account/password-reset/confirm/") {
    const body = await readJson(req);
    if (body.token !== "good-token") return send(res, 400, { token: ["This reset link has expired. Ask for a new one."] });
    const weak = WEAK(body.new_password);
    if (weak.length) return send(res, 400, { new_password: weak });
    return send(res, 200, { detail: "Your password has been changed. You can sign in now." });
  }
  if (path === "/account/auth/login/") return false;

  // Everything below needs a signed-in client.
  if (!user) return send(res, 401, { detail: "Given token not valid for any token type" });
  if (user.role !== "customer") return send(res, 403, { detail: "Sign in to your customer account to continue." });
  const access = (req.headers.authorization ?? "").replace(/^Bearer\s+/i, "");
  const state = stateFor(access, user);

  if (path === "/account/me/") {
    if (method === "GET") return send(res, 200, state.me);
    if (method === "PATCH") {
      const body = await readJson(req);
      if (body.name !== undefined && !String(body.name).trim()) return send(res, 400, { name: ["This field may not be blank."] });
      if (body.phone && !/^\+?[\d\s]{9,16}$/.test(String(body.phone))) {
        return send(res, 400, { phone: ["Enter a Ghana phone number, like 024 123 4567."] });
      }
      for (const key of ["name", "phone", "organisation", "marketing_consent"]) {
        if (body[key] !== undefined) state.me[key] = body[key];
      }
      return send(res, 200, state.me);
    }
    if (method === "DELETE") {
      const { password } = await readJson(req);
      if (password !== PASSWORD) return send(res, 400, { password: ["Your password is incorrect."] });
      // Accepted, but the account stays: tests run in parallel.
      return send(res, 204);
    }
  }
  if (method === "POST" && path === "/account/me/password/") {
    const body = await readJson(req);
    if (body.current_password !== PASSWORD) return send(res, 400, { current_password: ["Your current password is incorrect."] });
    const weak = WEAK(body.new_password);
    if (weak.length) return send(res, 400, { new_password: weak });
    return send(res, 204);
  }
  if (method === "POST" && path === "/account/verify-email/resend/") {
    return send(res, 200, { detail: state.me.email_verified ? "Your email is already confirmed." : "We've sent a new confirmation link." });
  }

  if (method === "GET" && path === "/account/bookings/") return send(res, 200, state.bookings.map(summary));

  const match = /^\/account\/bookings\/([^/]+)\/(.*)$/.exec(path);
  if (!match) return false;
  const booking = state.bookings.find((b) => b.reference === decodeURIComponent(match[1]));
  // Never 403: someone else's reference looks the same as a missing one.
  if (!booking) return send(res, 404, { detail: "Not found." });
  const rest = match[2];
  const now = new Date().toISOString();

  if (method === "GET" && rest === "") return send(res, 200, detail(booking));

  if (rest === "messages/") {
    if (method === "GET") return send(res, 200, booking.messages);
    if (method === "POST") {
      const body = String((await readJson(req)).body ?? "").trim();
      if (!body) return send(res, 400, { body: ["This field may not be blank."] });
      const message = { id: nextId++, body, from_customer: true, author_name: "You", created_at: now };
      booking.messages.push(message);
      booking.updated_at = now;
      return send(res, 201, message);
    }
  }

  const respond = /^quotes\/(\d+)\/respond\/$/.exec(rest);
  if (method === "POST" && respond) {
    const quote = booking.quotes.find((q) => q.id === Number(respond[1]));
    if (!quote) return send(res, 404, { detail: "Not found." });
    const { decision, note = "" } = await readJson(req);
    if (!["accept", "decline"].includes(decision)) return send(res, 400, { decision: [`"${decision}" is not a valid choice.`] });
    if (quote.status !== "sent") return send(res, 400, { non_field_errors: ["This quote has already been answered."] });
    if (quote.is_expired) return send(res, 400, { non_field_errors: ["This quote has expired. Message us for an updated one."] });
    quote.status = decision === "accept" ? "accepted" : "declined";
    quote.status_label = decision === "accept" ? "Accepted" : "Declined";
    quote.customer_note = String(note);
    quote.responded_at = now;
    if (decision === "accept") booking.status = "booked";
    booking.updated_at = now;
    return send(res, 200, detail(booking));
  }

  if (rest === "files/") {
    if (method === "GET") return send(res, 200, booking.files);
    if (method === "POST") {
      const upload = await readUpload(req);
      if (!upload.name) return send(res, 400, { file: ["Choose a file to upload."] });
      if (booking.files.length >= 20) return send(res, 400, { file: ["A booking can hold up to 20 files."] });
      const file = { id: nextId++, original_name: upload.name, size: upload.size, mime_type: upload.type, note: upload.note, url: "", created_at: now };
      booking.files.push(file);
      return send(res, 201, file);
    }
  }
  const fileMatch = /^files\/(\d+)\/$/.exec(rest);
  if (method === "DELETE" && fileMatch) {
    const before = booking.files.length;
    booking.files = booking.files.filter((f) => f.id !== Number(fileMatch[1]));
    return before === booking.files.length ? send(res, 404, { detail: "Not found." }) : send(res, 204);
  }

  if (method === "POST" && rest === "review/") {
    if (booking.status !== "completed") return send(res, 400, { non_field_errors: ["You can leave a review once the project is complete."] });
    if (booking.review) return send(res, 400, { non_field_errors: ["You've already reviewed this project."] });
    const body = await readJson(req);
    const errors = {};
    if (String(body.quote ?? "").trim().length < 20) errors.quote = ["Ensure this field has at least 20 characters."];
    if (!body.consent_to_publish) errors.consent_to_publish = ["Please agree so we can show your review on our site."];
    if (Object.keys(errors).length) return send(res, 400, errors);
    booking.review = { quote: String(body.quote).trim(), author_role: body.author_role ?? "", company: body.company ?? "", consent_to_publish: true, status: "in_review" };
    return send(res, 201, booking.review);
  }

  return false;
}
