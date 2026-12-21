import { data } from "react-router";

import type { Route } from "./+types/media-picker";
import { requireStaff } from "~/lib/auth/session.server";

// Placeholder: the media picker's JSON (images to choose from) for the content editor.
export async function loader({ request }: Route.LoaderArgs) {
  const staff = await requireStaff(request);
  return data({ results: [] as unknown[] }, { headers: staff.headers });
}
