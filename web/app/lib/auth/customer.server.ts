import { data, redirect } from "react-router";
import { z } from "zod";

import { ApiError, apiUrl } from "~/lib/api/client.server";
import { forwardHeaders } from "~/lib/api/forward.server";
import { env } from "~/lib/env.server";

import { homeFor, isStaff, parseRole } from "./roles";
import { sessionStore, signInUrl, type SignInReason } from "./session.server";

/*
 * The client portal's guard and API calls (/api/v1/account/...). Clients
 * share the staff sign-in cookie; the tokens in it are the ones the client
 * login handed out, so they work only on the account endpoints.
 *
 * As with staff pages, only the page's own loader or action renews the
 * access token: refresh tokens are single use, so two renewals at once
 * would sign the client out.
 */

const blank = z.string().nullish().transform((v) => v ?? "");

/** GET /account/me/ (CustomerMeSerializer). */
export const customerMeSchema = z.object({
  id: z.number(),
  name: blank,
  email: z.string(),
  role: z.string().nullable(),
  phone: blank,
  organisation: blank,
  marketing_consent: z.boolean().default(false),
  email_verified: z.boolean().default(false),
});

export type CustomerMe = z.infer<typeof customerMeSchema>;

export type Customer = {
  me: CustomerMe;
  /** A working access token for this request. */
  access: string;
  /** Pass on the page's response: it carries the renewed cookie, if any. */
  headers: Headers;
};

const UNREACHABLE = "We couldn't reach the Bezaleel server. Please try again in a moment.";

function bearer(access: string): Record<string, string> {
  return { Accept: "application/json", Authorization: `Bearer ${access}` };
}

async function fetchMe(access: string): Promise<Response> {
  return fetch(apiUrl("/account/me/"), { headers: bearer(access), signal: AbortSignal.timeout(env.API_TIMEOUT_MS) });
}

/** For every portal page's loader or action: the signed-in client, checked with the API. */
export async function requireCustomer(request: Request): Promise<Customer> {
  const store = sessionStore();
  const session = await store.getSession(request.headers.get("Cookie"));
  let access = session.get("access");
  const refresh = session.get("refresh");
  if (!access || !refresh) throw redirect(signInUrl(request));

  // Staff who open /account go to their own dashboard, before the API would
  // answer 403 and end a session that is fine for the studio.
  const cookieRole = parseRole(session.get("user")?.role);
  if (cookieRole && isStaff(cookieRole)) throw redirect(homeFor(cookieRole));

  const endSession = async (reason: SignInReason) =>
    redirect(signInUrl(request, reason), { headers: { "Set-Cookie": await store.destroySession(session) } });

  let changed = false;
  let reply: Response;
  try {
    reply = await fetchMe(access);
    if (reply.status === 401) {
      const renewed = await fetch(apiUrl("/account/auth/refresh/"), {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify({ refresh }),
        signal: AbortSignal.timeout(env.API_TIMEOUT_MS),
      });
      const tokens = z
        .object({ access: z.string(), refresh: z.string() })
        .safeParse(await renewed.json().catch(() => null));
      if (!renewed.ok || !tokens.success) throw await endSession("expired");
      access = tokens.data.access;
      session.set("access", tokens.data.access);
      session.set("refresh", tokens.data.refresh);
      changed = true;
      reply = await fetchMe(access);
    }
  } catch (error) {
    if (error instanceof Response) throw error;
    console.error("[portal] /account/me unreachable:", error);
    throw data(UNREACHABLE, { status: 503 });
  }

  if (reply.status === 401) throw await endSession("expired");
  if (reply.status === 403) throw await endSession("no-access");
  if (!reply.ok) {
    console.error(`[portal] /account/me failed with ${reply.status}`);
    throw data(UNREACHABLE, { status: 503 });
  }

  const parsed = customerMeSchema.safeParse(await reply.json().catch(() => null));
  const role = parsed.success ? parseRole(parsed.data.role ?? "customer") : null;
  if (!parsed.success || role !== "customer") throw await endSession("no-access");
  const me = parsed.data;

  // Keep the cookie's copy (the header's "My account" link) in step.
  const saved = session.get("user");
  if (!saved || saved.name !== me.name || saved.email !== me.email || saved.role !== "customer") {
    session.set("user", { id: me.id, name: me.name, email: me.email, role: "customer" });
    changed = true;
  }

  const headers = new Headers();
  if (changed) headers.set("Set-Cookie", await store.commitSession(session));
  return { me, access, headers };
}

/** Ends the client's session (after deleting the account); returns the cookie header. */
export async function endCustomerSession(request: Request): Promise<string> {
  const store = sessionStore();
  const session = await store.getSession(request.headers.get("Cookie"));
  return store.destroySession(session);
}

/** GET an account endpoint and check its shape. 404 stays a 404 (ApiError). */
export async function customerGet<S extends z.ZodType>(
  customer: Customer,
  path: string,
  schema: S,
): Promise<z.infer<S>> {
  let response: Response;
  try {
    response = await fetch(apiUrl(path), {
      headers: bearer(customer.access),
      signal: AbortSignal.timeout(env.API_TIMEOUT_MS),
    });
  } catch (cause) {
    throw new ApiError(`API unreachable: GET ${path} (${String(cause)})`, 503);
  }
  if (!response.ok) throw new ApiError(`API error ${response.status}: GET ${path}`, response.status);
  const parsed = schema.safeParse(await response.json());
  if (!parsed.success) {
    const fields = parsed.error.issues.map((i) => i.path.join(".") || "(root)").join(", ");
    throw new ApiError(`API shape changed: GET ${path} (fields: ${fields})`, 502);
  }
  return parsed.data;
}

export type Reply = { status: number; body: unknown };

/** Sends JSON (or a multipart form) to an account endpoint. Status 0: the server couldn't be reached. */
export async function customerSend(
  customer: Customer,
  method: "POST" | "PATCH" | "DELETE",
  path: string,
  body?: unknown,
): Promise<Reply> {
  const multipart = body instanceof FormData;
  try {
    const response = await fetch(apiUrl(path), {
      method,
      headers: {
        ...bearer(customer.access),
        ...(body === undefined || multipart ? {} : { "Content-Type": "application/json" }),
      },
      body: body === undefined ? undefined : multipart ? body : JSON.stringify(body),
      // Files take longer than a form.
      signal: AbortSignal.timeout(multipart ? Math.max(env.API_TIMEOUT_MS, 60_000) : env.API_TIMEOUT_MS),
    });
    return { status: response.status, body: await response.json().catch(() => null) };
  } catch (error) {
    console.error(`[portal] ${method} ${path} unreachable:`, error);
    return { status: 0, body: null };
  }
}

/** The public account endpoints (sign-up, verify, reset): no token, visitor IP forwarded for the rate limit. */
export async function publicAccountPost(request: Request, path: string, body: unknown): Promise<Reply> {
  try {
    const response = await fetch(apiUrl(path), {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json", ...forwardHeaders(request) },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(env.API_TIMEOUT_MS),
    });
    return { status: response.status, body: await response.json().catch(() => null) };
  } catch (error) {
    console.error(`[portal] POST ${path} unreachable:`, error);
    return { status: 0, body: null };
  }
}
