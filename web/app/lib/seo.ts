import type { MetaDescriptor } from "react-router";

import type { Image, Seo, Site } from "~/lib/api/schemas";
import { largestRendition } from "~/lib/images";

/** The parts of a route's meta args this file reads. */
type Match = { id: string; loaderData?: unknown } | undefined;
type MetaContext = {
  matches: ReadonlyArray<Match>;
  location: { pathname: string; search: string };
};

type RootData = { site?: Site | null; origin?: string };

/** The share picture used when a page has none of its own: 1200 x 630, a JPG every app can show. */
export const DEFAULT_SHARE_IMAGE = {
  path: "/og-default.jpg",
  width: 1200,
  height: 630,
  alt: "A Bezaleel Media crew filming on set, with the words Stories told with light and motion",
};

const FALLBACK_NAME = "Bezaleel Media Production";

function rootData(matches: ReadonlyArray<Match>): RootData {
  return (
    (matches.find((m) => m?.id === "root")?.loaderData as
      RootData | undefined) ?? {}
  );
}

/** Absolute address for a path or URL, so share cards and search engines can follow it. */
export function absoluteUrl(origin: string, pathOrUrl: string): string {
  if (/^https?:\/\//.test(pathOrUrl)) return pathOrUrl;
  return `${origin}${pathOrUrl.startsWith("/") ? "" : "/"}${pathOrUrl}`;
}

/** The address search engines should treat as the page: no filters, but keep the page number. */
function canonicalPath({ pathname, search }: MetaContext["location"]): string {
  const page = new URLSearchParams(search).get("page");
  const path = pathname !== "/" ? pathname.replace(/\/+$/, "") : "/";
  return page && page !== "1"
    ? `${path}?page=${encodeURIComponent(page)}`
    : path;
}

/** Plain text for a description: no tags, single spaces, cut at a word near 160 characters. */
export function plainDescription(text: string, max = 160): string {
  const clean = text
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), max - 30)).replace(/[\s,.;:]+$/, "")}…`;
}

export type Crumb = { name: string; path: string };

type Options = {
  /** The page's SEO block from the CMS; its fields win over the fallbacks below. */
  seo?: Seo | null;
  fallbackTitle?: string;
  fallbackDescription?: string;
  /** A picture for the share card when the SEO block has none, usually the cover. */
  image?: Image | null;
  type?: "website" | "article";
  /** For articles: when it went live, and who wrote it. */
  published?: string;
  author?: string;
  noindex?: boolean;
  /** Home > Section > Page, for the breadcrumb trail search results show. */
  crumbs?: Crumb[];
  /** Extra schema.org nodes for this page (a Service, a CreativeWork, an article). */
  schema?: Record<string, unknown>[];
};

/**
 * Every tag a page needs to show up well in search and as a link preview:
 * title, description, canonical address, Open Graph and Twitter cards with an
 * absolute image, robots, and schema.org data. Editors' SEO fields in the CMS
 * come first; each page passes sensible fallbacks for when they are empty.
 */
export function buildMeta(
  ctx: MetaContext,
  options: Options = {},
): MetaDescriptor[] {
  const { site, origin: rootOrigin } = rootData(ctx.matches);
  const origin = rootOrigin ?? "";
  const siteName = site?.site_name || FALLBACK_NAME;
  const { seo } = options;

  // The backend sends full titles ("Project | Studio"); add the name only when it is missing.
  const pageTitle = (seo?.title || options.fallbackTitle || "").trim();
  const suffix = ` | ${siteName}`;
  const isHome = !pageTitle || pageTitle === siteName;
  const title = isHome
    ? site?.tagline
      ? `${siteName} | ${site.tagline}`
      : siteName
    : pageTitle.endsWith(suffix)
      ? pageTitle
      : `${pageTitle}${suffix}`;
  const shortTitle = isHome ? siteName : title.slice(0, -suffix.length);

  const description = plainDescription(
    seo?.description ||
      options.fallbackDescription ||
      site?.seo.description ||
      `${siteName}: film, photography and live streaming from Accra, Ghana.`,
  );

  const url = absoluteUrl(origin, canonicalPath(ctx.location));
  const picked =
    seo?.share_image ?? options.image ?? site?.seo.share_image ?? null;
  const image = picked
    ? {
        url: absoluteUrl(origin, largestRendition(picked).url),
        width: largestRendition(picked).width,
        height: Math.round(
          (largestRendition(picked).width * picked.height) / picked.width,
        ),
        alt: picked.alt || shortTitle,
      }
    : {
        url: absoluteUrl(origin, DEFAULT_SHARE_IMAGE.path),
        width: DEFAULT_SHARE_IMAGE.width,
        height: DEFAULT_SHARE_IMAGE.height,
        alt: DEFAULT_SHARE_IMAGE.alt,
      };
  const type = options.type ?? "website";
  const handle = twitterHandle(site?.social.x);

  const tags: MetaDescriptor[] = [
    { title },
    { name: "description", content: description },
    { tagName: "link", rel: "canonical", href: url },
    { property: "og:site_name", content: siteName },
    { property: "og:locale", content: "en_GH" },
    { property: "og:type", content: type },
    { property: "og:url", content: url },
    { property: "og:title", content: shortTitle },
    { property: "og:description", content: description },
    { property: "og:image", content: image.url },
    { property: "og:image:width", content: String(image.width) },
    { property: "og:image:height", content: String(image.height) },
    { property: "og:image:alt", content: image.alt },
    { name: "twitter:card", content: "summary_large_image" },
    { name: "twitter:title", content: shortTitle },
    { name: "twitter:description", content: description },
    { name: "twitter:image", content: image.url },
    { name: "twitter:image:alt", content: image.alt },
  ];
  // Private pages get their noindex from the root layout, which covers every signed-in route.
  if (!options.noindex)
    tags.push({
      name: "robots",
      content: "index, follow, max-image-preview:large, max-snippet:-1",
    });
  if (handle) tags.push({ name: "twitter:site", content: handle });
  if (type === "article" && options.published) {
    tags.push({
      property: "article:published_time",
      content: options.published,
    });
    if (options.author)
      tags.push({ property: "article:author", content: options.author });
  }

  if (!options.noindex) {
    const org = { "@id": `${origin}/#organization` };
    const graph: Record<string, unknown>[] = [...(options.schema ?? [])];
    if (isHome && ctx.location.pathname === "/")
      graph.unshift(...siteSchema(origin, site, siteName, description));
    graph.push({
      "@type": "WebPage",
      "@id": `${url}#webpage`,
      url,
      name: shortTitle,
      description,
      inLanguage: "en-GH",
      isPartOf: { "@id": `${origin}/#website` },
      about: org,
      primaryImageOfPage: {
        "@type": "ImageObject",
        url: image.url,
        width: image.width,
        height: image.height,
      },
    });
    if (options.crumbs?.length) {
      graph.push({
        "@type": "BreadcrumbList",
        itemListElement: [{ name: "Home", path: "/" }, ...options.crumbs].map(
          (c, i) => ({
            "@type": "ListItem",
            position: i + 1,
            name: c.name,
            item: absoluteUrl(origin, c.path),
          }),
        ),
      });
    }
    tags.push({
      "script:ld+json": { "@context": "https://schema.org", "@graph": graph },
    });
  }
  return tags;
}

/** The studio and the website, described once on the home page for search engines. */
function siteSchema(
  origin: string,
  site: Site | null | undefined,
  siteName: string,
  description: string,
) {
  const sameAs = site
    ? Object.values(site.social).filter(
        (v): v is string => !!v && /^https?:\/\//.test(v),
      )
    : [];
  const logo = site?.logo
    ? absoluteUrl(origin, largestRendition(site.logo).url)
    : absoluteUrl(origin, "/brand/logo-on-light.png");
  const contact = site?.contact;
  return [
    {
      "@type": ["Organization", "ProfessionalService"],
      "@id": `${origin}/#organization`,
      name: siteName,
      url: `${origin}/`,
      logo: { "@type": "ImageObject", url: logo },
      image: absoluteUrl(origin, DEFAULT_SHARE_IMAGE.path),
      description,
      ...(site?.tagline ? { slogan: site.tagline } : {}),
      ...(contact?.email ? { email: contact.email } : {}),
      ...(contact?.phone ? { telephone: contact.phone } : {}),
      ...(contact?.address
        ? {
            address: {
              "@type": "PostalAddress",
              streetAddress: contact.address,
              addressCountry: "GH",
            },
          }
        : {}),
      areaServed: [
        { "@type": "Country", name: "Ghana" },
        { "@type": "Place", name: "West Africa" },
      ],
      knowsAbout: [
        "Videography",
        "Cinematography",
        "Photography",
        "Live streaming",
        "Documentary film",
        "Brand storytelling",
      ],
      ...(sameAs.length ? { sameAs } : {}),
    },
    {
      "@type": "WebSite",
      "@id": `${origin}/#website`,
      url: `${origin}/`,
      name: siteName,
      inLanguage: "en-GH",
      publisher: { "@id": `${origin}/#organization` },
    },
  ];
}

/** "@studio" from a profile link or a bare handle; nothing if it is neither. */
function twitterHandle(value: string | null | undefined): string | null {
  if (!value) return null;
  const match =
    value.match(/(?:x|twitter)\.com\/@?([A-Za-z0-9_]{1,15})/) ??
    value.match(/^@?([A-Za-z0-9_]{1,15})$/);
  return match ? `@${match[1]}` : null;
}

/** Shorthand for a page's own schema.org node, tied to the studio as its maker. */
export function orgRef(matches: ReadonlyArray<Match>) {
  return { "@id": `${rootData(matches).origin ?? ""}/#organization` };
}

export function imageUrl(
  matches: ReadonlyArray<Match>,
  image: Image | null | undefined,
): string | undefined {
  return image
    ? absoluteUrl(rootData(matches).origin ?? "", largestRendition(image).url)
    : undefined;
}

export function pageUrl(matches: ReadonlyArray<Match>, path: string): string {
  return absoluteUrl(rootData(matches).origin ?? "", path);
}
