import { data } from "react-router";

import type { Route } from "./+types/not-found";
import { DashboardError } from "~/components/dashboard/DashboardError";
import { requireViewer } from "~/lib/auth/session.server";

/** An unknown address inside the dashboard: a 404 that keeps the sidebar. */
export async function loader({ request }: Route.LoaderArgs) {
  await requireViewer(request, "staff");
  throw data("Not found", { status: 404 });
}

export function meta() {
  return [{ title: "Not found | Bezaleel Studio" }, { name: "robots", content: "noindex" }];
}

export default function DashboardNotFound() {
  return null;
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return <DashboardError error={error} />;
}
