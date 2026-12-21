import { redirect } from "react-router";

import type { Route } from "./+types/logout";
import { logout } from "~/lib/api/auth.server";
import { signOut } from "~/lib/auth/session.server";

/** Sign out is a POST (a form button), so a link or prefetch can't sign anyone out. */
export async function action({ request }: Route.ActionArgs) {
  const { access, refresh, cookie } = await signOut(request);
  await logout(access, refresh);
  // Lands on the sign-in page with a confirmation, ready for the next person.
  return redirect("/login?reason=signed-out", { headers: { "Set-Cookie": cookie } });
}

export function loader() {
  return redirect("/");
}
