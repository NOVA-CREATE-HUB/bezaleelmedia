import type { Route } from "./+types/account";
import { SignedInHome } from "~/components/auth/SignedInHome";
import { requireViewer } from "~/lib/auth/session.server";

/** The client portal (/account). Clients only; staff are sent to /dashboard. */
export async function loader({ request }: Route.LoaderArgs) {
  return { viewer: await requireViewer(request, "customer") };
}

export function meta() {
  return [{ title: "My account | Bezaleel Media Production" }, { name: "robots", content: "noindex" }];
}

export default function Account({ loaderData }: Route.ComponentProps) {
  return (
    <SignedInHome
      viewer={loaderData.viewer}
      eyebrow="My account"
      intro="Your bookings, messages and quotes will live here, so you always know where your project stands."
    />
  );
}
