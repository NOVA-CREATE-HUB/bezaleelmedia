import { z } from "zod";

import { parseRole } from "~/lib/auth/roles";
import type { Viewer } from "~/lib/auth/session.server";
import { env } from "~/lib/env.server";

import { apiUrl } from "./client.server";
import { forwardHeaders } from "./forward.server";

/*
 * Sign-in calls (dashboard-api.md §2). One sign-in form for everyone: staff
 * first, then clients; the role in the reply decides where they go.
 */

/*
 * The backend's staff login refuses client accounts with a 403 ("Customers
 * sign in on the website"), so a 403 there means "try the client login". The
 * client endpoint is in the portal plan (M5C) but not built yet; its path is
 * set here so it is one line to change when it lands.
 */
const STAFF_LOGIN = "/dashboard/auth/login/";
const CUSTOMER_LOGIN = "/account/auth/login/";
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

export async function login(request: Request, email: string, password: string): Promise<LoginResult> {
  const staff = await attempt(request, STAFF_LOGIN, email, password);
  if (staff !== "not-staff") return staff;
  const client = await attempt(request, CUSTOMER_LOGIN, email, password);
  if (client === "not-staff") return { ok: false, message: UNREACHABLE };
  return client;
}

async function attempt(
  request: Request,
  path: string,
  email: string,
  password: string,
): Promise<LoginResult | "not-staff"> {
  let response: Response;
  try {
    response = await fetch(apiUrl(path), {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json", ...forwardHeaders(request) },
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
  // Right password, but a client account at the staff door.
  if (response.status === 403 && path === STAFF_LOGIN) return "not-staff";
  if (response.status === 404 && path === CUSTOMER_LOGIN) {
    return { ok: false, message: "Client accounts aren't open yet. Please contact the Bezaleel team about your booking." };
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
