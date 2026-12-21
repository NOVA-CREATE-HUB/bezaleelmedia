import { describe, expect, it } from "vitest";

import type { Site } from "~/lib/api/schemas";
import { buildMeta, plainDescription } from "~/lib/seo";

const site = {
  site_name: "Bezaleel Media Production",
  tagline: "Visual storytelling from Accra",
  menus: { main: [], footer: [] },
  contact: {
    email: "hello@studio.test",
    phone: "+233 24 000 0000",
    whatsapp: "",
    address: "East Legon, Accra",
    map_url: "",
  },
  social: {
    instagram: "https://instagram.com/studio",
    youtube: "",
    facebook: "",
    x: "https://x.com/studio",
    tiktok: "",
    linkedin: "",
    vimeo: "",
  },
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
} as Site;

const ctx = (
  path = "/services",
  search = "",
  rootSite: Site | null = site,
) => ({
  matches: [
    {
      id: "root",
      loaderData: { site: rootSite, origin: "https://bezaleel.test" },
    },
  ],
  location: { pathname: path, search },
});

type Tags = ReturnType<typeof buildMeta>;
const find = (tags: Tags, key: string) =>
  tags.find(
    (t) =>
      ("name" in t && t.name === key) ||
      ("property" in t && t.property === key),
  ) as { content?: string } | undefined;
const graph = (tags: Tags) =>
  (
    tags.find((t) => "script:ld+json" in t) as
      { "script:ld+json": { "@graph": { "@type": unknown }[] } } | undefined
  )?.["script:ld+json"]["@graph"] ?? [];

describe("buildMeta", () => {
  it("titles a page with the editor's SEO title and the site name", () => {
    const tags = buildMeta(ctx(), { seo: { title: "Documentaries" } });
    expect(tags[0]).toEqual({
      title: "Documentaries | Bezaleel Media Production",
    });
    expect(find(tags, "og:title")?.content).toBe("Documentaries");
  });

  it("does not add the site name twice when the backend already did", () => {
    const tags = buildMeta(ctx(), {
      seo: { title: "Harvest Convention | Bezaleel Media Production" },
    });
    expect(tags[0]).toEqual({
      title: "Harvest Convention | Bezaleel Media Production",
    });
  });

  it("gives the home page the name and tagline, and describes the studio for search engines", () => {
    const tags = buildMeta(ctx("/"), {
      seo: { title: "Bezaleel Media Production" },
    });
    expect(tags[0]).toEqual({
      title: "Bezaleel Media Production | Visual storytelling from Accra",
    });
    const types = graph(tags).map((n) => n["@type"]);
    expect(types).toContainEqual(["Organization", "ProfessionalService"]);
    expect(types).toContain("WebSite");
    expect(find(tags, "twitter:site")?.content).toBe("@studio");
  });

  it("links the canonical address without filters but keeps the page number", () => {
    const tags = buildMeta(ctx("/journal", "?page=2&utm_source=x"), {
      fallbackTitle: "Journal",
    });
    expect(tags).toContainEqual({
      tagName: "link",
      rel: "canonical",
      href: "https://bezaleel.test/journal?page=2",
    });
    expect(find(tags, "og:url")?.content).toBe(
      "https://bezaleel.test/journal?page=2",
    );
  });

  it("prefers the page's own description, then its fallback, then the site's", () => {
    expect(
      find(
        buildMeta(ctx(), { fallbackDescription: "All our services." }),
        "description",
      )?.content,
    ).toBe("All our services.");
    expect(find(buildMeta(ctx(), {}), "description")?.content).toBe(
      "Film, photography and live production from Accra.",
    );
  });

  it("uses the cover, then the site's share image, then the branded default", () => {
    const cover = {
      ...site.seo.share_image!,
      alt: "Cover",
      renditions: [{ width: 1600, url: "/media/cover.webp" }],
      width: 1600,
      height: 900,
    };
    const withCover = buildMeta(ctx(), { image: cover });
    expect(find(withCover, "og:image")?.content).toBe(
      "https://bezaleel.test/media/cover.webp",
    );
    expect(find(withCover, "og:image:height")?.content).toBe("900");
    expect(find(buildMeta(ctx(), {}), "og:image")?.content).toBe(
      "https://cdn.test/share.webp",
    );
    const noSite = buildMeta(ctx("/contact", "", null), {
      fallbackTitle: "Contact",
    });
    expect(noSite[0]).toEqual({ title: "Contact | Bezaleel Media Production" });
    expect(find(noSite, "og:image")?.content).toBe(
      "https://bezaleel.test/og-default.jpg",
    );
  });

  it("adds a breadcrumb trail from Home", () => {
    const tags = buildMeta(ctx("/services/photography"), {
      fallbackTitle: "Photography",
      crumbs: [
        { name: "Services", path: "/services" },
        { name: "Photography", path: "/services/photography" },
      ],
    });
    const crumbs = graph(tags).find(
      (n) => n["@type"] === "BreadcrumbList",
    ) as unknown as { itemListElement: { name: string; item: string }[] };
    expect(crumbs.itemListElement.map((c) => c.name)).toEqual([
      "Home",
      "Services",
      "Photography",
    ]);
    expect(crumbs.itemListElement[2].item).toBe(
      "https://bezaleel.test/services/photography",
    );
  });

  it("leaves private pages without robots or schema tags (the layout marks them noindex)", () => {
    const tags = buildMeta(ctx("/login"), {
      fallbackTitle: "Sign in",
      noindex: true,
    });
    expect(find(tags, "robots")).toBeUndefined();
    expect(tags.some((t) => "script:ld+json" in t)).toBe(false);
  });
});

describe("plainDescription", () => {
  it("strips tags and cuts long text at a word", () => {
    const long = `<p>${"Lights, camera and a crew that cares. ".repeat(10)}</p>`;
    const out = plainDescription(long);
    expect(out.length).toBeLessThanOrEqual(160);
    expect(out).not.toContain("<");
    expect(out.endsWith("…")).toBe(true);
  });
});
