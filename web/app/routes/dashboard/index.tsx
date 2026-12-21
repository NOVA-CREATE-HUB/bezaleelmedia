import { redirect } from "react-router";

import type { Route } from "./+types/index";
import { homeFor } from "~/lib/auth/roles";
import { requireStaff } from "~/lib/auth/session.server";

/** /dashboard sends each person to their own role's overview. */
export async function loader({ request }: Route.LoaderArgs) {
  const { me, headers } = await requireStaff(request);
  throw redirect(homeFor(me.role), { headers });
}
