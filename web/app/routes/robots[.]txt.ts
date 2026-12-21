import type { Route } from "./+types/robots[.]txt";
import { indexable, siteOrigin } from "~/lib/env.server";

/**
 * robots.txt. The live site lets search engines in, keeps them out of the
 * signed-in areas and points them at the sitemap. Preview deployments and
 * laptops ask to be left out entirely, so test copies never show up in search.
 */
export function loader({ request }: Route.LoaderArgs) {
  const origin = siteOrigin(request);
  const lines = indexable()
    ? [
        "User-agent: *",
        "Allow: /",
        "Disallow: /dashboard",
        "Disallow: /account",
        "Disallow: /preview",
        "",
        `Sitemap: ${origin}/sitemap.xml`,
        "",
      ]
    : [
        "# This is not the live site, so it stays out of search results.",
        "User-agent: *",
        "Disallow: /",
        "",
      ];
  return new Response(lines.join("\n"), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
