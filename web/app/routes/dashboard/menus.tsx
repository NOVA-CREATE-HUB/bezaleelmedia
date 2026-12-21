import { data, useNavigation } from "react-router";

import type { Route } from "./+types/menus";
import { DashboardError } from "~/components/dashboard/DashboardError";
import { MenuEditor, MenuView } from "~/components/dashboard/site/MenuEditor";
import { PageHead } from "~/components/dashboard/site/fields";
import { requireStaff } from "~/lib/auth/session.server";
import { toNodes, type FormErrors } from "~/lib/dashboard/site";
import { getMenus, menuSchema, pageChoices, save } from "~/lib/dashboard/site.server";

/*
 * /dashboard/menus: the main menu and the footer menu (dashboard-api.md §6).
 * Every member of staff can read them; Publishers and Administrators
 * (can_manage_menus) edit them. Each menu is saved whole with
 * PUT menus/{location}/, so the site never shows half a change.
 */

export async function loader({ request }: Route.LoaderArgs) {
  const staff = await requireStaff(request);
  const canEdit = staff.me.permissions.can_manage_menus;
  const [menus, pages] = await Promise.all([getMenus(staff), canEdit ? pageChoices(staff) : Promise.resolve(null)]);
  return data({ menus, pages, canEdit }, { headers: staff.headers });
}

type Result = { location: string; ok: boolean; errors?: FormErrors; at: number };

export async function action({ request }: Route.ActionArgs) {
  const staff = await requireStaff(request);
  const form = await request.formData();
  const location = String(form.get("location") ?? "");
  const at = Date.now();
  if (!/^[a-z]+$/.test(location)) {
    return data<Result>({ location, ok: false, errors: { form: "Choose the main or footer menu." }, at }, { headers: staff.headers });
  }
  let tree: unknown;
  try {
    tree = JSON.parse(String(form.get("tree") ?? "[]"));
  } catch {
    return data<Result>({ location, ok: false, errors: { form: "The menu couldn't be read. Please try again." }, at }, { headers: staff.headers });
  }
  const result = await save(staff, "PUT", `/dashboard/menus/${location}/`, tree, menuSchema);
  return data<Result>(
    result.ok ? { location, ok: true, at } : { location, ok: false, errors: result.errors, at },
    { headers: staff.headers },
  );
}

export function meta() {
  return [{ title: "Menus | Bezaleel Studio" }, { name: "robots", content: "noindex" }];
}

export default function MenusPage({ loaderData, actionData }: Route.ComponentProps) {
  const { menus, pages, canEdit } = loaderData;
  const navigation = useNavigation();
  const savingLocation = navigation.state === "submitting" ? String(navigation.formData?.get("location") ?? "") : "";

  return (
    <div className="grid gap-[clamp(20px,2.4vw,32px)]">
      <PageHead
        eyebrow="Site"
        title="Menus"
        intro={
          canEdit
            ? "The links in the website's header and footer. Arrange them here, then save each menu. Visitors see the change straight away."
            : "The links in the website's header and footer. Only a Publisher can change them."
        }
      />
      <div className="dash-grid menu-grid">
        {menus.map((menu) =>
          canEdit ? (
            <MenuEditor
              // A fresh editor whenever the saved menu changes, so it shows what
              // the site now has. (The save's reply arrives before the reloaded
              // menu, so keying on the reply would rebuild from the old one.)
              key={`${menu.location}-${JSON.stringify(menu.items)}`}
              location={menu.location}
              name={menu.name}
              initial={toNodes(menu.items)}
              pages={pages}
              reply={actionData?.location === menu.location ? actionData : undefined}
              busy={savingLocation === menu.location}
            />
          ) : (
            <MenuView key={menu.location} location={menu.location} name={menu.name} items={menu.items} />
          ),
        )}
      </div>
    </div>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return <DashboardError error={error} />;
}
