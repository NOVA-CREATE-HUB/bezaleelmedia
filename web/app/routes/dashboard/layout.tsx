import { Outlet } from "react-router";

import type { Route } from "./+types/layout";
import { DashboardShell } from "~/components/dashboard/DashboardShell";
import type { StaffRole } from "~/lib/auth/roles";
import { requireViewer } from "~/lib/auth/session.server";

/*
 * The frame around every dashboard page. It reads the sign-in cookie only
 * and never calls the API: each page's own loader checks the account with
 * requireStaff (see why in lib/auth/session.server.ts).
 */
export async function loader({ request }: Route.LoaderArgs) {
  const viewer = await requireViewer(request, "staff");
  return { viewer: { name: viewer.name, email: viewer.email, role: viewer.role as StaffRole } };
}

export default function DashboardLayout({ loaderData }: Route.ComponentProps) {
  return (
    <DashboardShell viewer={loaderData.viewer}>
      <Outlet />
    </DashboardShell>
  );
}
