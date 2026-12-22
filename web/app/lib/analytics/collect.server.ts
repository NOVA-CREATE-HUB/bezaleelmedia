import { apiUrl } from "~/lib/api/client.server";
import { clientIp } from "~/lib/api/forward.server";
import { isStaff, type Role } from "~/lib/auth/roles";
import { env } from "~/lib/env.server";

import { parseConsent } from "./consent";
import { isTrackedPath, utmFrom, type TrackEvent } from "./events";

/*
 * Sends events to Django's collector (POST /analytics/events/). Django only
 * takes them from our server: the shared secret proves it, and the visitor's
 * IP and browser go along in headers so Django can make its anonymous daily
 * visitor id. Nothing here may slow or break a page: a short timeout, every
 * error swallowed.
 */

const TIMEOUT_MS = 1500;

/** Do Not Track, Global Privacy Control, or "Essential only" on our cookie banner: we record nothing at all. */
export function optedOut(request: Request): boolean {
  return (
    request.headers.get("dnt") === "1" ||
    request.headers.get("sec-gpc") === "1" ||
    parseConsent(request.headers.get("cookie")) === "essential"
  );
}

/** The two-letter country the host's edge adds, when it adds one. */
function country(request: Request): string {
  const raw =
    request.headers.get("x-vercel-ip-country") ??
    request.headers.get("cf-ipcountry") ??
    request.headers.get("x-country-code") ??
    "";
  return /^[A-Za-z]{2}$/.test(raw) ? raw.toUpperCase() : "";
}

function collectorHeaders(request: Request): Record<string, string> | null {
  if (!env.FRONTEND_SHARED_SECRET) return null;
  // No proxy in front of a laptop, so no forwarded address; Django needs one.
  const ip =
    clientIp(request) ?? (env.NODE_ENV === "production" ? null : "127.0.0.1");
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "X-Frontend-Secret": env.FRONTEND_SHARED_SECRET,
    "X-Client-UA": (request.headers.get("user-agent") ?? "").slice(0, 400),
  };
  if (ip) headers["X-Client-IP"] = ip;
  const where = country(request);
  if (where) headers["X-Client-Country"] = where;
  return headers;
}

/** Forward a batch. Resolves when Django answers or the timeout passes; never rejects. */
export async function sendEvents(
  request: Request,
  events: TrackEvent[],
): Promise<void> {
  if (!events.length || optedOut(request)) return;
  const headers = collectorHeaders(request);
  if (!headers) return;
  try {
    const response = await fetch(apiUrl("/analytics/events/"), {
      method: "POST",
      headers,
      body: JSON.stringify({ events }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    // Drain the body so the connection is freed.
    await response.text();
  } catch {
    // Tracking is best effort; the page never hears about it.
  }
}

/**
 * The page view for a public page the browser asked for directly (a first
 * visit, a reload, a shared link). Called from the root loader, so it covers
 * every page in one place. Client-side moves between pages are sent by the
 * browser tracker instead, because React Router doesn't rerun the root
 * loader for them.
 */
export function recordPageView(
  request: Request,
  viewer: { role: Role } | null,
): void {
  try {
    if (request.method !== "GET") return;
    const url = new URL(request.url);
    // .data requests are React Router fetching data during client navigation.
    if (url.pathname.endsWith(".data")) return;
    if (!isTrackedPath(url.pathname)) return;
    if (viewer && isStaff(viewer.role)) return;
    if (
      request.headers.get("purpose") === "prefetch" ||
      request.headers.get("sec-purpose")?.includes("prefetch")
    )
      return;
    const event: TrackEvent = {
      type: "page_view",
      path: url.pathname,
      occurred_at: new Date().toISOString(),
      ...utmFrom(url.searchParams),
    };
    const referrer = request.headers.get("referer");
    if (referrer) event.referrer = referrer.slice(0, 500);
    void sendEvents(request, [event]);
  } catch {
    // Never let measuring a page break it.
  }
}
