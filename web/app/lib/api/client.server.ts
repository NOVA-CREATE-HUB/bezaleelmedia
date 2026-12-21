import { data } from "react-router";
import type { z } from "zod";

import { env } from "~/lib/env.server";

/*
 * The only place the app talks to the backend. It runs on our server, never
 * in the browser, so Django needs no CORS and its address stays private.
 *
 * - 404 from the API becomes a 404 page.
 * - A response that does not match the agreed shape fails loudly with the
 *   path and the fields that differ, instead of rendering half a page.
 */

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function apiUrl(path: string): string {
  const base = env.API_URL.replace(/\/+$/, "");
  const rest = path.startsWith("/") ? path : `/${path}`;
  return `${base}${rest}`;
}

export async function apiGet<S extends z.ZodType>(path: string, schema: S): Promise<z.infer<S>> {
  const url = apiUrl(path);
  let response: Response;
  try {
    response = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(env.API_TIMEOUT_MS),
    });
  } catch (cause) {
    throw new ApiError(`API unreachable: GET ${path} (${String(cause)})`, 503);
  }

  if (response.status === 404) {
    throw data("Not found", { status: 404 });
  }
  if (!response.ok) {
    throw new ApiError(`API error ${response.status}: GET ${path}`, response.status);
  }

  const parsed = schema.safeParse(await response.json());
  if (!parsed.success) {
    const fields = parsed.error.issues.map((i) => i.path.join(".") || "(root)").join(", ");
    throw new ApiError(`API shape changed: GET ${path} (fields: ${fields})`, 502);
  }
  return parsed.data;
}
