// Mock of the backend's analytics collector (apps/analytics/views.py,
// EventCollectView): POST /analytics/events/ from the frontend server only,
// always 202. Keeps the last batches in memory so the e2e suite can see what
// was sent, with a test hook:
//   GET /__test/analytics/?ua=<text>  batches whose forwarded browser contains <text>
// Return false when the request isn't one of this area's.

const KEEP = 500;
const batches = [];

export default async function tracking(ctx) {
  const { req, res, path, url, send, readJson } = ctx;
  if (req.method === "POST" && path === "/analytics/events/") {
    if (!req.headers["x-frontend-secret"]) {
      return send(res, 403, { detail: "Events are only accepted from the website's server." });
    }
    const body = await readJson(req);
    const events = Array.isArray(body.events) ? body.events : null;
    if (!events) return send(res, 400, { events: ["Send a list of events."] });
    batches.push({
      at: new Date().toISOString(),
      ua: String(req.headers["x-client-ua"] ?? ""),
      ip: String(req.headers["x-client-ip"] ?? ""),
      country: String(req.headers["x-client-country"] ?? ""),
      events: events.slice(0, 25),
    });
    if (batches.length > KEEP) batches.splice(0, batches.length - KEEP);
    return send(res, 202, { accepted: Math.min(25, events.length), dropped: Math.max(0, events.length - 25) });
  }
  if (req.method === "GET" && path === "/__test/analytics/") {
    const ua = url.searchParams.get("ua") ?? "";
    return send(res, 200, batches.filter((b) => !ua || b.ua.includes(ua)));
  }
  return false;
}
