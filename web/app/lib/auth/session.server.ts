import { createCookieSessionStorage, redirect } from "react-router";

import { env } from "~/lib/env.server";
import { requestPath } from "~/lib/request-path";

import { homeFor, isStaff, parseRole, type Role } from "./roles";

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

/**
 * Guards a signed-in area. Not signed in: to the sign-in page, coming back
 * here afterwards. Signed in to the other area (a client on /dashboard, staff
 * on /account): to their own.
 */
export async function requireViewer(request: Request, area: "staff" | "customer"): Promise<Viewer> {
  const viewer = await getViewer(request);
  if (!viewer) {
    // Client navigations add React Router's own ?_routes=; leave it behind.
    const params = new URL(request.url).searchParams;
    params.delete("_routes");
    const search = params.toString();
    const here = requestPath(request) + (search ? `?${search}` : "");
    throw redirect(`/login?next=${encodeURIComponent(here)}`);
  }
  if ((area === "staff") !== isStaff(viewer.role)) throw redirect(homeFor(viewer.role));
  return viewer;
}
