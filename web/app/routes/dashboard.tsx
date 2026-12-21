import type { Route } from "./+types/dashboard";
import { SignedInHome } from "~/components/auth/SignedInHome";
import { requireViewer } from "~/lib/auth/session.server";

/** The studio dashboard (/dashboard). Staff only; clients are sent to /account. */
export async function loader({ request }: Route.LoaderArgs) {
  return { viewer: await requireViewer(request, "staff") };
}

export function meta() {
  return [{ title: "Dashboard | Bezaleel Media Production" }, { name: "robots", content: "noindex" }];
}

export default function Dashboard({ loaderData }: Route.ComponentProps) {
  return (
    <SignedInHome
      viewer={loaderData.viewer}
      eyebrow="Dashboard"
      intro="Content, media, enquiries and settings will live here. What you see depends on your role."
    />
  );
}
