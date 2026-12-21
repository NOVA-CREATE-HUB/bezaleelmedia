import { z } from "zod";

/*
 * Every server-side environment read goes through here. Nothing in this file
 * reaches the browser bundle (the .server suffix guarantees it).
 */
const envSchema = z.object({
  API_URL: z.url().default("http://localhost:4010/api/v1"),
  SITE_URL: z.url().default("http://localhost:5173"),
  API_TIMEOUT_MS: z.coerce.number().int().positive().default(8000),
  NODE_ENV: z.string().default("development"),
  /**
   * Signs the sign-in cookie. Required in production (see sessionSecret in
   * lib/auth/session.server.ts); a fixed value is fine on a laptop.
   */
  SESSION_SECRET: z.preprocess((v) => (v === "" ? undefined : v), z.string().min(32).optional()),
  /**
   * Shared with the backend (its FRONTEND_SHARED_SECRET). Sent with the
   * visitor's IP so Django can limit sign-in attempts per visitor rather than
   * per our server. Optional locally; set it on the host.
   */
  FRONTEND_SHARED_SECRET: z.string().default(""),
});

export const env = envSchema.parse(process.env);
