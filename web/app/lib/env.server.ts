import { z } from "zod";

/*
 * Every server-side environment read goes through here. Nothing in this file
 * reaches the browser bundle (the .server suffix guarantees it).
 */
const envSchema = z.object({
  API_URL: z.url().default("http://localhost:4010/api/v1"),
  /** The public address, for canonical links, share cards and the sitemap. Falls back to the request's own. */
  SITE_URL: z.preprocess((v) => (v === "" ? undefined : v), z.url().optional()),
  VERCEL_PROJECT_PRODUCTION_URL: z.string().optional(),
  VERCEL_ENV: z.string().optional(),
  API_TIMEOUT_MS: z.coerce.number().int().positive().default(8000),
  NODE_ENV: z.string().default("development"),
  /**
   * Signs the sign-in cookie. Required in production (see sessionSecret in
   * lib/auth/session.server.ts); a fixed value is fine on a laptop.
   */
  SESSION_SECRET: z.preprocess(
    (v) => (v === "" ? undefined : v),
    z.string().min(32).optional(),
  ),
  /**
   * Shared with the backend (its FRONTEND_SHARED_SECRET). Sent with the
   * visitor's IP so Django can limit sign-in attempts per visitor rather than
   * per our server. Optional locally; set it on the host.
   */
  FRONTEND_SHARED_SECRET: z.string().default(""),
});

export const env = envSchema.parse(process.env);

/** The site's public origin with no trailing slash: SITE_URL, then Vercel's production domain, then this request's. */
export function siteOrigin(request: Request): string {
  if (env.SITE_URL) return env.SITE_URL.replace(/\/+$/, "");
  if (env.VERCEL_ENV === "production" && env.VERCEL_PROJECT_PRODUCTION_URL)
    return `https://${env.VERCEL_PROJECT_PRODUCTION_URL}`;
  const url = new URL(request.url);
  // Behind a proxy the request says http; trust the forwarded scheme.
  const proto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  return `${proto || url.protocol.replace(":", "")}://${request.headers.get("x-forwarded-host") ?? url.host}`;
}

/** Only the real, public site may be indexed; previews and laptops stay out of search. */
export function indexable(): boolean {
  return env.VERCEL_ENV
    ? env.VERCEL_ENV === "production"
    : env.NODE_ENV === "production";
}
