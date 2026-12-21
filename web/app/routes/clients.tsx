import type { Route } from "./+types/clients";
import { PageHero } from "~/components/page/PageHero";
import { siteFromMatches } from "~/lib/root-data";
import { buildMeta } from "~/lib/seo";

// Stub until this page is built.
export const handle = { navTone: "dark" };

export function meta({ matches }: Route.MetaArgs) {
  return buildMeta({ site: siteFromMatches(matches), fallbackTitle: "Clients and testimonials" });
}

export default function Page() {
  return <PageHero eyebrow="Clients" title="Clients and testimonials" />;
}
