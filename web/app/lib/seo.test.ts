import { describe, expect, it } from "vitest";

import type { Site } from "~/lib/api/schemas";
import { buildMeta } from "~/lib/seo";

const site: Pick<Site, "site_name" | "seo"> = {
  site_name: "Bezaleel Media Production",
  seo: {
    title: null,
    description: "Film, photography and live production from Accra.",
    share_image: {
      id: 9,
      alt: "Bezaleel crew on set",
      width: 2400,
      height: 1260,
      focal_point: null,
      renditions: [{ width: 2400, url: "https://cdn.test/share.webp" }],
    },
  },
};

const find = (tags: ReturnType<typeof buildMeta>, key: string) =>
  tags.find((t) => ("name" in t && t.name === key) || ("property" in t && t.property === key));

describe("buildMeta", () => {
  it("titles a page with the editor's SEO title and the site name", () => {
    const tags = buildMeta({ site, seo: { title: "Documentaries" } });
    expect(tags[0]).toEqual({ title: "Documentaries | Bezaleel Media Production" });
  });

  it("uses the site name alone on the home page", () => {
    const tags = buildMeta({ site, seo: { title: null } });
    expect(tags[0]).toEqual({ title: "Bezaleel Media Production" });
  });

  it("falls back to the site's description and share image when the page has none", () => {
    const tags = buildMeta({ site, seo: {} });
    expect(find(tags, "description")).toMatchObject({ content: "Film, photography and live production from Accra." });
    expect(find(tags, "og:image")).toMatchObject({ content: "https://cdn.test/share.webp" });
    expect(find(tags, "twitter:card")).toMatchObject({ content: "summary_large_image" });
  });

  it("still gives a title when the site settings could not load", () => {
    const tags = buildMeta({ site: null, fallbackTitle: "Contact" });
    expect(tags[0]).toEqual({ title: "Contact | Bezaleel Media Production" });
    expect(find(tags, "description")).toBeUndefined();
  });
});
