import { createCookieSessionStorage, data, redirect } from "react-router";
import { z } from "zod";

import { apiUrl } from "~/lib/api/client.server";
import { env } from "~/lib/env.server";
import { requestPath } from "~/lib/request-path";

import { deskRole, homeFor, isStaff, parseRole, type Role, type StaffRole } from "./roles";

/*
 * The sign-in lives in an httpOnly cookie on our own server, as agreed with
 * the backend (dashboard-api.md §2): the browser never sees the tokens, and
 * the server adds the Bearer header when it calls the API.
 */

export type Viewer = { id: number; name: string; email: string; role: Role };

type SessionData = { access: string; refresh: string; user: Viewer };

let storage: ReturnType<typeof createCookieSessionStorage<SessionData>> | undefined;

function sessionSecret(): string {
  if (env.SESSION_SECRET) return env.SESSION_SECRET;
  if (env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET is not set. Sign-in needs it in production (see .env.example).");
  }
  return "local-development-only-secret-not-for-production";
}

/** Made on first use, so public pages still render if the secret is missing. */
function sessions() {
  storage ??= createCookieSessionStorage<SessionData>({
    cookie: {
      name: "bz_session",
      httpOnly: true,
      sameSite: "lax",
      secure: env.NODE_ENV === "production",
      path: "/",
      // The backend's refresh token lives a day; the cookie no longer.
      maxAge: 60 * 60 * 24,
      secrets: [sessionSecret()],
    },
  });
  return storage;
}

/** The sign-in cookie's store, for the client portal's own guard (lib/auth/customer.server.ts). */
export function sessionStore() {
  return sessions();
}

/** The signed-in person, or null. Never throws: a bad cookie is no sign-in. */
export async function getViewer(request: Request): Promise<Viewer | null> {
  if (!request.headers.get("Cookie")?.includes("bz_session=")) return null;
  try {
    const session = await sessions().getSession(request.headers.get("Cookie"));
    const user = session.get("user");
    const role = parseRole(user?.role);
    return user && role ? { ...user, role } : null;
  } catch (error) {
    console.error("[session] could not read the sign-in cookie:", error);
    return null;
  }
}

/** Starts a session and sends the person on; returns the redirect response. */
export async function signIn(request: Request, data: SessionData, to: string) {
  const store = sessions();
  const session = await store.getSession(request.headers.get("Cookie"));
  session.set("access", data.access);
  session.set("refresh", data.refresh);
  session.set("user", data.user);
  return redirect(to, { headers: { "Set-Cookie": await store.commitSession(session) } });
}

/** Ends the session; hands back the refresh token so the API can revoke it. */
export async function signOut(request: Request) {
  const store = sessions();
  const session = await store.getSession(request.headers.get("Cookie"));
  return {
    access: session.get("access"),
    refresh: session.get("refresh"),
    cookie: await store.destroySession(session),
  };
}

/** Why someone was sent back to the sign-in page; the page explains it. */
export type SignInReason = "expired" | "no-access";

/** The sign-in page, coming back to this address afterwards. */
export function signInUrl(request: Request, reason?: SignInReason): string {
  // Client navigations add React Router's own ?_routes=; leave it behind.
  const params = new URL(request.url).searchParams;
  params.delete("_routes");
  const search = params.toString();
  const here = requestPath(request) + (search ? `?${search}` : "");
  const query = new URLSearchParams({ next: here });
  if (reason) query.set("reason", reason);
  return `/login?${query.toString()}`;
}

/**
 * Guards a signed-in area using the cookie alone (no API call). Not signed
 * in: to the sign-in page, coming back here afterwards. Signed in to the
 * other area (a client on /dashboard, staff on /account): to their own.
 */
export async function requireViewer(request: Request, area: "staff" | "customer"): Promise<Viewer> {
  const viewer = await getViewer(request);
  if (!viewer) throw redirect(signInUrl(request));
  if ((area === "staff") !== isStaff(viewer.role)) throw redirect(homeFor(viewer.role));
  return viewer;
}

/* ---------- Staff pages: the live account from the API ---------- */

const flag = z.boolean().default(false);

/** GET /dashboard/me/ (dashboard-api.md §2). Unknown flags default to "can't". */
export const meSchema = z.object({
  id: z.number(),
  name: z.string().default(""),
  email: z.string(),
  role: z.string().nullable(),
  permissions: z
    .object({
      can_publish: flag,
      can_delete: flag,
      can_export: flag,
      can_edit_home: flag,
      can_manage_settings: flag,
      can_manage_menus: flag,
      can_manage_users: flag,
      can_manage_customers: flag,
      can_view_activity: flag,
      can_export_analytics: flag,
    })
    .prefault({}),
});

export type Me = Omit<z.infer<typeof meSchema>, "role"> & { role: StaffRole };

export type Staff = {
  me: Me;
  /** A working access token for staff API calls in this request. */
  access: string;
  /** Pass on the page's response: it carries the renewed cookie, if any. */
  headers: Headers;
};

const UNREACHABLE = "We couldn't reach the studio server. Please try again in a moment.";

async function post(path: string, body: unknown): Promise<Response> {
  return fetch(apiUrl(path), {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(env.API_TIMEOUT_MS),
  });
}

async function fetchMe(access: string): Promise<Response> {
  return fetch(apiUrl("/dashboard/me/"), {
    headers: { Accept: "application/json", Authorization: `Bearer ${access}` },
    signal: AbortSignal.timeout(env.API_TIMEOUT_MS),
  });
}

/**
 * For every staff page's loader or action. Asks the API who is signed in, so
 * the role and permissions are always current, and renews the 30-minute
 * access token with the refresh token when it has run out.
 *
 * Only the page's own loader calls this, never the dashboard layout as well:
 * refresh tokens are single use (rotation with a blacklist), so two loaders
 * renewing at the same moment would sign the person out.
 *
 * A dashboard that belongs to one role (/dashboard/editor and so on) sends
 * anyone with another role to their own.
 */
export async function requireStaff(request: Request): Promise<Staff> {
  const store = sessions();
  const session = await store.getSession(request.headers.get("Cookie"));
  let access = session.get("access");
  const refresh = session.get("refresh");
  if (!access || !refresh) throw redirect(signInUrl(request));

  // A client who wanders into the dashboard goes to their own area, as the
  // layout sends them too. Checked before the API, which would answer 403
  // and end a session that is fine for the portal.
  const cookieRole = parseRole(session.get("user")?.role);
  if (cookieRole && !isStaff(cookieRole)) throw redirect(homeFor(cookieRole));

  const endSession = async (reason: SignInReason) =>
    redirect(signInUrl(request, reason), { headers: { "Set-Cookie": await store.destroySession(session) } });

  let changed = false;
  let reply: Response;
  try {
    reply = await fetchMe(access);
    if (reply.status === 401) {
      const renewed = await post("/dashboard/auth/refresh/", { refresh });
      const tokens = z.object({ access: z.string(), refresh: z.string() }).safeParse(await renewed.json().catch(() => null));
      if (!renewed.ok || !tokens.success) throw await endSession("expired");
      access = tokens.data.access;
      session.set("access", tokens.data.access);
      session.set("refresh", tokens.data.refresh);
      changed = true;
      reply = await fetchMe(access);
    }
  } catch (error) {
    if (error instanceof Response) throw error;
    console.error("[session] /me unreachable:", error);
    throw data(UNREACHABLE, { status: 503 });
  }

  if (reply.status === 401) throw await endSession("expired");
  if (reply.status === 403) throw await endSession("no-access");
  if (!reply.ok) {
    console.error(`[session] /me failed with ${reply.status}`);
    throw data(UNREACHABLE, { status: 503 });
  }

  const parsed = meSchema.safeParse(await reply.json().catch(() => null));
  const role = parsed.success ? parseRole(parsed.data.role) : null;
  if (!parsed.success || !role || !isStaff(role)) throw await endSession("no-access");
  const me: Me = { ...parsed.data, role: role as StaffRole };

  // Keep the cookie's copy (used by the header and the sidebar) in step with
  // the account, e.g. after an Administrator changes someone's role.
  const saved = session.get("user");
  if (!saved || saved.role !== me.role || saved.name !== me.name || saved.email !== me.email) {
    session.set("user", { id: me.id, name: me.name, email: me.email, role: me.role });
    changed = true;
  }

  const headers = new Headers();
  if (changed) headers.set("Set-Cookie", await store.commitSession(session));

  const owner = deskRole(requestPath(request));
  if (owner && owner !== me.role) throw redirect(homeFor(me.role), { headers });

  return { me, access, headers };
}
