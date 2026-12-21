import type { Site } from "~/lib/api/schemas";

type Match = { id: string; loaderData?: unknown } | undefined;

/** The site settings the root loader fetched, for a page's meta function. */
export function siteFromMatches(matches: ReadonlyArray<Match>): Site | null {
  const root = matches.find((m) => m?.id === "root")?.loaderData as { site?: Site | null } | undefined;
  return root?.site ?? null;
}
