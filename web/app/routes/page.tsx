import { data } from "react-router";

import type { Route } from "./+types/page";
import { PAGE_TITLES } from "~/lib/pages";
import { siteFromMatches } from "~/lib/root-data";
import { buildMeta } from "~/lib/seo";

export function loader({ request }: Route.LoaderArgs) {
  const path = new URL(request.url).pathname.replace(/\/+$/, "") || "/";
  const page = PAGE_TITLES[path];
  if (!page) throw data("Not found", { status: 404 });
  return page;
}

export function meta({ loaderData, matches }: Route.MetaArgs) {
  return buildMeta({ site: siteFromMatches(matches), fallbackTitle: loaderData?.title });
}

export default function Page({ loaderData }: Route.ComponentProps) {
  return (
    <section className="frame flex flex-col gap-6 py-(--section-gap)">
      <p className="label text-safelight">{loaderData.label}</p>
      <h1 className="font-display text-display">{loaderData.title}</h1>
    </section>
  );
}
