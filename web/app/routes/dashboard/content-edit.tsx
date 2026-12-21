import { data } from "react-router";

import type { Route } from "./+types/content-edit";
import { ContentEditor } from "~/components/dashboard/content/Editor";
import { DashboardError } from "~/components/dashboard/DashboardError";
import { requireStaff } from "~/lib/auth/session.server";
import { itemName } from "~/lib/dashboard/content";
import { contentAction } from "~/lib/dashboard/content-action.server";
import { getItem, idFrom, loadEditor, typeFrom, valuesOf } from "~/lib/dashboard/content.server";

/*
 * /dashboard/content/:type/:id: one item in the editor
 * (GET /dashboard/{type}/{id}/). Saving PATCHes it; the workflow bar
 * submits, publishes, unpublishes, sends back, previews and deletes. The
 * API enforces every rule; the bar only offers what the role can do.
 */

export async function loader({ request, params }: Route.LoaderArgs) {
  const def = typeFrom(params.type);
  const id = idFrom(params.id);
  const staff = await requireStaff(request);
  const item = await getItem(staff, def, id);
  const editor = await loadEditor(staff, def, item, valuesOf(def, item));
  return data(
    {
      editor,
      title: itemName(def, item),
      created: new URL(request.url).searchParams.get("done") === "created",
    },
    { headers: staff.headers },
  );
}

export async function action({ request, params }: Route.ActionArgs) {
  return contentAction(request, typeFrom(params.type), idFrom(params.id));
}

export function meta({ loaderData }: Route.MetaArgs) {
  return [{ title: `${loaderData?.title ?? "Edit"} | Bezaleel Studio` }, { name: "robots", content: "noindex" }];
}

export default function EditContent({ loaderData, actionData }: Route.ComponentProps) {
  const { editor, created } = loaderData;
  return (
    <ContentEditor
      key={`${editor.type}-${editor.id}-${editor.version}-${editor.status}`}
      data={editor}
      result={actionData}
      created={created}
    />
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return <DashboardError error={error} />;
}
