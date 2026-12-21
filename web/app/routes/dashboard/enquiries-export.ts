import type { Route } from "./+types/enquiries-export";
import { apiUrl } from "~/lib/api/client.server";
import { requireStaff } from "~/lib/auth/session.server";
import { apiQuery, readFilters } from "~/lib/dashboard/enquiries.server";
import { env } from "~/lib/env.server";

/*
 * /dashboard/enquiries/export?format=csv|xlsx: the inbox as a file, with the
 * same filters. Passes the backend's file straight through
 * (GET /dashboard/enquiries/export/). Publishers and Administrators only; the
 * backend checks that too.
 */
export async function loader({ request }: Route.LoaderArgs) {
  const staff = await requireStaff(request);
  const url = new URL(request.url);
  const format = url.searchParams.get("format") === "xlsx" ? "xlsx" : "csv";

  if (!staff.me.permissions.can_export) {
    return new Response("Your role can't export enquiries. Ask a Publisher or Administrator.", {
      status: 403,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  const query = apiQuery(readFilters(url), { format });
  let reply: Response;
  try {
    reply = await fetch(apiUrl(`/dashboard/enquiries/export/?${query}`), {
      headers: { Authorization: `Bearer ${staff.access}` },
      signal: AbortSignal.timeout(env.API_TIMEOUT_MS * 4),
    });
  } catch (error) {
    console.error("[enquiries] export unreachable:", error);
    return new Response("We couldn't reach the studio server. Please try again in a moment.", {
      status: 503,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
  if (!reply.ok) {
    console.error(`[enquiries] export failed with ${reply.status}`);
    return new Response("The export didn't work. Please try again in a moment.", {
      status: reply.status === 403 ? 403 : 502,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  const headers = new Headers(staff.headers);
  headers.set("Content-Type", reply.headers.get("Content-Type") ?? "application/octet-stream");
  headers.set(
    "Content-Disposition",
    reply.headers.get("Content-Disposition") ?? `attachment; filename="enquiries.${format}"`,
  );
  headers.set("Cache-Control", "no-store");
  return new Response(reply.body, { status: 200, headers });
}
