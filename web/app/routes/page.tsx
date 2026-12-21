import { data } from "react-router";

import type { Route } from "./+types/page";
import { PAGE_TITLES } from "~/lib/pages";
import { requestPath } from "~/lib/request-path";
import { siteFromMatches } from "~/lib/root-data";
import { buildMeta } from "~/lib/seo";

export function loader({ request }: Route.LoaderArgs) {
  const page = PAGE_TITLES[requestPath(request)];
  if (!page) throw data("Not found", { status: 404 });
  return page;
}

export function meta({ loaderData, matches }: Route.MetaArgs) {
  return buildMeta({ site: siteFromMatches(matches), fallbackTitle: loaderData?.title });
}

export default function Page({ loaderData }: Route.ComponentProps) {
  return (
    <section className="w page-top flex flex-col gap-6">
      <p className="eb">{loaderData.label}</p>
      <h1 className="h1">{loaderData.title}</h1>
    </section>
  );
}
