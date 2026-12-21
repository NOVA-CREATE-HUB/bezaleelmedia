import { z } from "zod";

import { parseRole } from "~/lib/auth/roles";
import type { Viewer } from "~/lib/auth/session.server";
import { env } from "~/lib/env.server";

import { apiUrl } from "./client.server";

/*
 * Sign-in calls (dashboard-api.md §2). Staff and clients share one login
 * endpoint; the role in the reply decides where they go (portal plan M5C.2).
 */

const LOGIN = "/dashboard/auth/login/";
const LOGOUT = "/dashboard/auth/logout/";

const loginReplySchema = z.object({
  access: z.string(),
  refresh: z.string(),
  user: z.object({
    id: z.number(),
    name: z.string().default(""),
    email: z.string(),
    role: z.string(),
  }),
});

export type LoginResult =
  | { ok: true; access: string; refresh: string; user: Viewer }
  | { ok: false; message: string };

const UNREACHABLE = "We couldn't reach the server. Please try again in a moment.";

/** The first human message in a DRF error body, if there is one. */
function firstMessage(body: unknown): string | null {
  if (!body || typeof body !== "object") return null;
  const record = body as Record<string, unknown>;
  for (const key of ["non_field_errors", "detail", "email", "password"]) {
    const value = record[key];
    if (typeof value === "string" && value) return value;
    if (Array.isArray(value) && typeof value[0] === "string") return value[0];
  }
  return null;
}

export async function login(email: string, password: string): Promise<LoginResult> {
  let response: Response;
  try {
    response = await fetch(apiUrl(LOGIN), {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
      signal: AbortSignal.timeout(env.API_TIMEOUT_MS),
    });
  } catch (cause) {
    console.error("[auth] login unreachable:", cause);
    return { ok: false, message: UNREACHABLE };
  }

  const body: unknown = await response.json().catch(() => null);

  if (response.status === 429) {
    return { ok: false, message: firstMessage(body) ?? "Too many sign-in attempts. Please wait a minute and try again." };
  }
  if (response.status === 400 || response.status === 401) {
    return { ok: false, message: firstMessage(body) ?? "Email or password is incorrect." };
  }
  if (!response.ok) {
    console.error(`[auth] login failed with ${response.status}`);
    return { ok: false, message: UNREACHABLE };
  }

  const parsed = loginReplySchema.safeParse(body);
  const role = parsed.success ? parseRole(parsed.data.user.role) : null;
  if (!parsed.success || !role) {
    console.error("[auth] login reply did not match the agreed shape or had an unknown role");
    return { ok: false, message: "This account can't sign in here. Please contact the Bezaleel team." };
  }
  const { access, refresh, user } = parsed.data;
  return { ok: true, access, refresh, user: { id: user.id, name: user.name, email: user.email, role } };
}

/** Revokes the refresh token. Best effort: signing out locally always works. */
export async function logout(access: string | undefined, refresh: string | undefined): Promise<void> {
  if (!refresh) return;
  try {
    await fetch(apiUrl(LOGOUT), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(access ? { Authorization: `Bearer ${access}` } : {}),
      },
      body: JSON.stringify({ refresh }),
      signal: AbortSignal.timeout(env.API_TIMEOUT_MS),
    });
  } catch (cause) {
    console.error("[auth] logout could not reach the API:", cause);
  }
}
