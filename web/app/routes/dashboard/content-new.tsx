import { data } from "react-router";

import type { Route } from "./+types/content-new";
import { ContentEditor } from "~/components/dashboard/content/Editor";
import { DashboardError } from "~/components/dashboard/DashboardError";
import { requireStaff } from "~/lib/auth/session.server";
import { TYPES, blankValues } from "~/lib/dashboard/content";
import { contentAction } from "~/lib/dashboard/content-action.server";
import { loadEditor, typeFrom } from "~/lib/dashboard/content.server";

/*
 * /dashboard/content/:type/new: an empty editor. Creating it makes a draft
 * (POST /dashboard/{type}/) and moves on to the item's own address.
 */

export async function loader({ request, params }: Route.LoaderArgs) {
  const def = typeFrom(params.type);
  const staff = await requireStaff(request);
  const editor = await loadEditor(staff, def, null, blankValues(def));
  return data({ editor }, { headers: staff.headers });
}

export async function action({ request, params }: Route.ActionArgs) {
  return contentAction(request, typeFrom(params.type), null);
}

export function meta({ loaderData }: Route.MetaArgs) {
  const noun = loaderData ? TYPES[loaderData.editor.type].noun : "item";
  return [{ title: `New ${noun} | Bezaleel Studio` }, { name: "robots", content: "noindex" }];
}

export default function NewContent({ loaderData, actionData }: Route.ComponentProps) {
  return <ContentEditor key={loaderData.editor.type} data={loaderData.editor} result={actionData} created={false} />;
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return <DashboardError error={error} />;
}
