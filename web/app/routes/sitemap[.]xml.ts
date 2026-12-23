import type { Route } from "./+types/sitemap[.]xml";
import { apiGet } from "~/lib/api/client.server";
import {
  postsPageSchema,
  projectsPageSchema,
  servicesSchema,
  type Image,
} from "~/lib/api/schemas";
import { siteOrigin } from "~/lib/env.server";
import { largestRendition } from "~/lib/images";
import { absoluteUrl } from "~/lib/seo";

/** The fixed public pages, most important first. */
const PAGES: [path: string, priority: string, changefreq: string][] = [
  ["/", "1.0", "weekly"],
  ["/portfolio", "0.9", "weekly"],
  ["/services", "0.9", "monthly"],
  ["/book", "0.9", "yearly"],
  ["/showreel", "0.8", "monthly"],
  ["/about", "0.7", "yearly"],
  ["/clients", "0.7", "monthly"],
  ["/journal", "0.7", "weekly"],
  ["/contact", "0.6", "yearly"],
  ["/privacy", "0.2", "yearly"],
];

type Entry = {
  path: string;
  priority: string;
  changefreq: string;
  lastmod?: string;
  images?: { url: string; title: string }[];
};

/** Every page of a paged list, stopping at the last page (and at 50 pages, as a guard). */
async function allPages<T>(
  path: string,
  read: (url: string) => Promise<{ next: string | null; results: T[] }>,
) {
  const items: T[] = [];
  for (let page = 1; page <= 50; page += 1) {
    const result = await read(`${path}?page=${page}`);
    items.push(...result.results);
    if (!result.next) break;
  }
  return items;
}

function escapeXml(value: string): string {
  return value.replace(
    /[<>&'"]/g,
    (c) =>
      ({
        "<": "&lt;",
        ">": "&gt;",
        "&": "&amp;",
        "'": "&apos;",
        '"': "&quot;",
      })[c] ?? c,
  );
}

/**
 * sitemap.xml for search engines: the fixed pages plus every published
 * service, project and journal post, with their cover pictures. Built from the
 * live API on each request (and cached for an hour), so a page an editor
 * publishes is listed without a redeploy. If the API is down the fixed pages
 * are still listed rather than returning an error.
 */
export async function loader({ request }: Route.LoaderArgs) {
  const origin = siteOrigin(request);
  const cover = (image: Image | null, title: string) =>
    image
      ? [{ url: absoluteUrl(origin, largestRendition(image).url), title }]
      : [];

  const [services, projects, posts] = await Promise.all([
    apiGet("/services/", servicesSchema).catch(() => []),
    allPages("/projects/", (p) => apiGet(p, projectsPageSchema)).catch(
      () => [],
    ),
    allPages("/posts/", (p) => apiGet(p, postsPageSchema)).catch(() => []),
  ]);

  const entries: Entry[] = [
    ...PAGES.map(([path, priority, changefreq]) => ({
      path,
      priority,
      changefreq,
    })),
    ...services.map((s) => ({
      path: `/services/${s.slug}`,
      priority: "0.8",
      changefreq: "monthly",
      images: cover(s.cover, s.title),
    })),
    ...projects.map((p) => ({
      path: `/portfolio/${p.slug}`,
      priority: "0.8",
      changefreq: "monthly",
      images: cover(p.cover, p.title),
    })),
    ...posts.map((p) => ({
      path: `/journal/${p.slug}`,
      priority: "0.6",
      changefreq: "yearly",
      lastmod: p.published_at.slice(0, 10),
      images: cover(p.cover, p.title),
    })),
  ];

  const body = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">',
    ...entries.map((e) =>
      [
        "  <url>",
        `    <loc>${escapeXml(absoluteUrl(origin, e.path))}</loc>`,
        e.lastmod ? `    <lastmod>${e.lastmod}</lastmod>` : "",
        `    <changefreq>${e.changefreq}</changefreq>`,
        `    <priority>${e.priority}</priority>`,
        ...(e.images ?? []).map(
          (img) =>
            `    <image:image><image:loc>${escapeXml(img.url)}</image:loc><image:title>${escapeXml(img.title)}</image:title></image:image>`,
        ),
        "  </url>",
      ]
        .filter(Boolean)
        .join("\n"),
    ),
    "</urlset>",
    "",
  ].join("\n");

  return new Response(body, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=3600",
    },
  });
}
