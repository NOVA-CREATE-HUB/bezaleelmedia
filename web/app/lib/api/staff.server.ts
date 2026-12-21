import type { z } from "zod";

import type { Staff } from "~/lib/auth/session.server";
import { env } from "~/lib/env.server";

import { ApiError, apiUrl } from "./client.server";

/*
 * Calls to the staff API (/api/v1/dashboard/...) with the signed-in person's
 * token. Use the token requireStaff handed back in the same request; it has
 * already been renewed if it needed to be.
 */

export async function staffGet<S extends z.ZodType>(staff: Staff, path: string, schema: S): Promise<z.infer<S>> {
  let response: Response;
  try {
    response = await fetch(apiUrl(path), {
      headers: { Accept: "application/json", Authorization: `Bearer ${staff.access}` },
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

/** Sends JSON to the staff API; returns the status and the parsed body (or null). */
export async function staffSend(
  staff: Staff,
  method: "POST" | "PUT" | "PATCH" | "DELETE",
  path: string,
  body?: unknown,
): Promise<{ status: number; body: unknown }> {
  const response = await fetch(apiUrl(path), {
    method,
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${staff.access}`,
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(env.API_TIMEOUT_MS),
  });
  return { status: response.status, body: await response.json().catch(() => null) };
}
