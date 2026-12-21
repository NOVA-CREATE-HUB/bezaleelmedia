import type { Route } from "./+types/book";
import { PageHero } from "~/components/page/PageHero";
import { siteFromMatches } from "~/lib/root-data";
import { buildMeta } from "~/lib/seo";

// Stub until this page is built.
export const handle = { navTone: "dark" };

export function meta({ matches }: Route.MetaArgs) {
  return buildMeta({ site: siteFromMatches(matches), fallbackTitle: "Book a project" });
}

export default function Page() {
  return <PageHero eyebrow="Book a project" title="Book a project" />;
}
