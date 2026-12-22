import type { Route } from "./+types/events";
import { MAX_BATCH, isTrackedPath, validEvents } from "~/lib/analytics/events";
import { optedOut, sendEvents } from "~/lib/analytics/collect.server";
import { parseConsent } from "~/lib/analytics/consent";
import { isStaff } from "~/lib/auth/roles";
import { getViewer } from "~/lib/auth/session.server";

/*
 * POST /events: the browser tracker's batches (components/layout/Tracker.tsx).
 * Checked here, then forwarded to Django with the shared secret and the
 * visitor's IP and browser. Always answers 204, fast, whatever happens, so
 * tracking can never show up as an error on a page.
 */

const MAX_BYTES = 16_000;
const done = () =>
  new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });

export async function action({ request }: Route.ActionArgs) {
  try {
    if (request.method !== "POST" || optedOut(request)) return done();
    // Browser tracking only runs for visitors who accepted analytics on the cookie banner.
    if (parseConsent(request.headers.get("cookie")) !== "all") return done();
    // Only our own pages send here.
    const origin = request.headers.get("origin");
    if (origin && origin !== new URL(request.url).origin) return done();
    const viewer = await getViewer(request);
    if (viewer && isStaff(viewer.role)) return done();

    const raw = await request.text();
    if (!raw || raw.length > MAX_BYTES) return done();
    let body: unknown;
    try {
      body = JSON.parse(raw);
    } catch {
      return done();
    }
    const events = validEvents(body)
      .filter((e) => !e.path || isTrackedPath(e.path))
      .slice(0, MAX_BATCH)
      // Where a visit came from is read from the first page request on our
      // server, never from the browser.
      .map((e) => ({
        ...e,
        referrer: undefined,
        utm_source: undefined,
        utm_medium: undefined,
        utm_campaign: undefined,
      }));
    await sendEvents(request, events);
  } catch {
    // Swallowed on purpose: see above.
  }
  return done();
}

export function loader() {
  return new Response("Send events with POST.", {
    status: 405,
    headers: { Allow: "POST" },
  });
}
