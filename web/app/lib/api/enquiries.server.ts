import { apiUrl } from "~/lib/api/client.server";
import { env } from "~/lib/env.server";

/*
 * POST /enquiries/ (public-api.md §4), from our server only. The shared
 * secret and the visitor's address let the API throttle per visitor rather
 * than per website.
 */

export type EnquiryResult =
  | { ok: true; reference: string }
  | { ok: false; fieldErrors: Record<string, string>; formError?: string };

function visitorIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || request.headers.get("x-real-ip") || "";
}

const first = (v: unknown) => (Array.isArray(v) ? String(v[0] ?? "") : typeof v === "string" ? v : "");

export async function sendEnquiry(request: Request, body: Record<string, unknown>): Promise<EnquiryResult> {
  let response: Response;
  try {
    response = await fetch(apiUrl("/enquiries/"), {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "X-Frontend-Secret": env.FRONTEND_SHARED_SECRET ?? "",
        "X-Client-IP": visitorIp(request),
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(env.API_TIMEOUT_MS),
    });
  } catch {
    return { ok: false, fieldErrors: {}, formError: "We couldn't send that just now. Please try again in a moment." };
  }

  const json = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (response.status === 201) return { ok: true, reference: String(json.reference ?? "") };
  if (response.status === 429) {
    return { ok: false, fieldErrors: {}, formError: first(json.detail) || "Too many submissions. Please try again in a few minutes." };
  }
  if (response.status === 400) {
    const fieldErrors: Record<string, string> = {};
    for (const [key, value] of Object.entries(json)) {
      if (key !== "non_field_errors" && key !== "detail") fieldErrors[key] = first(value);
    }
    return { ok: false, fieldErrors, formError: first(json.non_field_errors) || undefined };
  }
  return { ok: false, fieldErrors: {}, formError: "We couldn't send that just now. Please try again in a moment." };
}
