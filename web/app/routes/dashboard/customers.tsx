import type { Route } from "./+types/customers";
import { DashboardError } from "~/components/dashboard/DashboardError";
import { requireStaff } from "~/lib/auth/session.server";

// Placeholder: replaced by the screen's real module.
export async function loader({ request }: Route.LoaderArgs) {
  await requireStaff(request);
  return null;
}

export default function Placeholder() {
  return <h1 className="dash-title">Customers</h1>;
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return <DashboardError error={error} />;
}
