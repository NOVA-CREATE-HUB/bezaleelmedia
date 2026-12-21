import { env } from "~/lib/env.server";

/*
 * Every visitor reaches Django through our server, so Django sees our IP for
 * all of them. For calls that are limited per visitor (sign-in, enquiries) we
 * forward the visitor's IP with the shared secret, and Django trusts the IP
 * only when the secret matches (security-deploy.md §2).
 */

/** The visitor's IP: the first address the host's proxy recorded. */
export function clientIp(request: Request): string | null {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || request.headers.get("x-real-ip")?.trim() || null;
}

export function forwardHeaders(request: Request): Record<string, string> {
  const ip = clientIp(request);
  if (!env.FRONTEND_SHARED_SECRET || !ip) return {};
  return { "X-Frontend-Secret": env.FRONTEND_SHARED_SECRET, "X-Client-IP": ip };
}
