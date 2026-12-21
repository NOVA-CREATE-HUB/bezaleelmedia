import type { Route } from "./+types/analytics-export";
import { apiUrl } from "~/lib/api/client.server";
import { requireStaff } from "~/lib/auth/session.server";
import { apiQuery, EXPORT_VIEWS, readPeriod, type ExportView } from "~/lib/dashboard/analytics";
import { env } from "~/lib/env.server";

/*
 * /dashboard/analytics/export?view=overview&days=30: one analytics section
 * as a CSV file, for the same period as the page. Passes the backend's file
 * straight through (GET /dashboard/analytics/export/). Publishers and
 * Administrators only (can_export_analytics); the backend checks that too.
 */

const text = (body: string, status: number) =>
  new Response(body, { status, headers: { "Content-Type": "text/plain; charset=utf-8" } });

export async function loader({ request }: Route.LoaderArgs) {
  const staff = await requireStaff(request);
  if (!staff.me.permissions.can_export_analytics) {
    return text("Your role can't download analytics. Ask a Publisher or Administrator.", 403);
  }
  const url = new URL(request.url);
  const asked = url.searchParams.get("view") ?? "";
  const view: ExportView = (EXPORT_VIEWS as readonly string[]).includes(asked) ? (asked as ExportView) : "overview";
  const query = apiQuery(readPeriod(url.searchParams), { view });

  let reply: Response;
  try {
    reply = await fetch(apiUrl(`/dashboard/analytics/export/?${query}`), {
      headers: { Authorization: `Bearer ${staff.access}` },
      signal: AbortSignal.timeout(env.API_TIMEOUT_MS * 4),
    });
  } catch (error) {
    console.error("[analytics] export unreachable:", error);
    return text("We couldn't reach the studio server. Please try again in a moment.", 503);
  }
  if (!reply.ok) {
    console.error(`[analytics] export failed with ${reply.status}`);
    return text("The download didn't work. Please try again in a moment.", reply.status === 403 ? 403 : 502);
  }

  const headers = new Headers(staff.headers);
  headers.set("Content-Type", reply.headers.get("Content-Type") ?? "text/csv; charset=utf-8");
  headers.set("Content-Disposition", reply.headers.get("Content-Disposition") ?? `attachment; filename="bezaleel-${view}.csv"`);
  headers.set("Cache-Control", "no-store");
  return new Response(reply.body, { status: 200, headers });
}
