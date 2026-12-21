import { data } from "react-router";

import type { Route } from "./+types/desk";
import { DashboardError } from "~/components/dashboard/DashboardError";
import { DeskView } from "~/components/dashboard/Desk";
import { ROLE_LABELS } from "~/lib/auth/roles";
import { requireStaff } from "~/lib/auth/session.server";
import { loadDesk } from "~/lib/dashboard/desk.server";
import { firstName, greeting } from "~/lib/dashboard/format";

/*
 * /dashboard/editor, /dashboard/publisher and /dashboard/admin: one module,
 * three routes. requireStaff sends anyone on another role's address to their
 * own, so each person only ever sees the overview for their role.
 */
export async function loader({ request }: Route.LoaderArgs) {
  const staff = await requireStaff(request);
  const now = new Date();
  const desk = await loadDesk(staff, now);
  return data(
    {
      role: staff.me.role,
      greeting: greeting(now),
      firstName: firstName(staff.me.name, staff.me.email),
      desk,
    },
    { headers: staff.headers },
  );
}

export function meta({ loaderData }: Route.MetaArgs) {
  const role = loaderData ? `${ROLE_LABELS[loaderData.role]} overview` : "Dashboard";
  return [{ title: `${role} | Bezaleel Studio` }, { name: "robots", content: "noindex" }];
}

export default function DeskPage({ loaderData }: Route.ComponentProps) {
  return <DeskView {...loaderData} />;
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return <DashboardError error={error} />;
}
