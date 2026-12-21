import type { Image, Seo, Site } from "~/lib/api/schemas";
import { largestRendition } from "~/lib/images";

type MetaTag = { title: string } | { name: string; content: string } | { property: string; content: string };

/**
 * Title, description and social-sharing tags for one page, from the SEO
 * fields editors fill in the CMS. The backend already fills empty fields
 * from the site defaults; the fallbacks here cover pages with no SEO block
 * and an API that could not be reached.
 */
export function buildMeta(options: {
  site: Pick<Site, "site_name" | "seo"> | null | undefined;
  seo?: Seo | null;
  fallbackTitle?: string;
  url?: string;
}): MetaTag[] {
  const { site, seo, fallbackTitle, url } = options;
  const siteName = site?.site_name ?? "Bezaleel Media Production";
  const pageTitle = seo?.title || fallbackTitle;
  const title = pageTitle && pageTitle !== siteName ? `${pageTitle} | ${siteName}` : siteName;
  const description = seo?.description || site?.seo.description || "";
  const image: Image | null | undefined = seo?.share_image ?? site?.seo.share_image;

  const tags: MetaTag[] = [
    { title },
    { property: "og:title", content: title },
    { property: "og:site_name", content: siteName },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: image ? "summary_large_image" : "summary" },
  ];
  if (description) {
    tags.push({ name: "description", content: description }, { property: "og:description", content: description });
  }
  if (url) tags.push({ property: "og:url", content: url });
  if (image) {
    tags.push({ property: "og:image", content: largestRendition(image).url }, { property: "og:image:alt", content: image.alt });
  }
  return tags;
}
