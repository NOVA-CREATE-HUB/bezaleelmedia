import { describe, expect, it } from "vitest";

import {
  describeUsage,
  duration,
  fileSize,
  firstMessage,
  focalFromClick,
  focalFromKey,
  focalWords,
  kindForFile,
  mediaApiQuery,
  mediaHref,
  missingAlt,
  moveId,
  parseTags,
  readMediaFilters,
} from "./media";

describe("media helpers", () => {
  it("names file sizes in plain units", () => {
    expect(fileSize(0)).toBe("Unknown size");
    expect(fileSize(900)).toBe("900 bytes");
    expect(fileSize(5427)).toBe("5 KB");
    expect(fileSize(2_400_000)).toBe("2.3 MB");
  });

  it("works out the kind of a chosen file", () => {
    expect(kindForFile("image/png", "a.png")).toBe("image");
    expect(kindForFile("video/mp4", "reel.mp4")).toBe("video");
    expect(kindForFile("", "brief.PDF")).toBe("document");
    expect(kindForFile("application/vnd.openxmlformats-officedocument.wordprocessingml.document", "x.docx")).toBe("document");
  });

  it("flags images without alt text unless decorative", () => {
    expect(missingAlt({ kind: "image", alt_text: " ", is_decorative: false })).toBe(true);
    expect(missingAlt({ kind: "image", alt_text: "", is_decorative: true })).toBe(false);
    expect(missingAlt({ kind: "document", alt_text: "", is_decorative: false })).toBe(false);
  });

  it("splits tags and drops blanks and repeats", () => {
    expect(parseTags("weddings, Kumasi ,, crew, WEDDINGS")).toEqual(["weddings", "Kumasi", "crew"]);
    expect(parseTags("")).toEqual([]);
  });

  it("turns a click into a focal point, kept inside the picture", () => {
    const rect = { left: 100, top: 50, width: 400, height: 200 };
    expect(focalFromClick(200, 100, rect)).toEqual({ x: 0.25, y: 0.25 });
    expect(focalFromClick(900, -10, rect)).toEqual({ x: 1, y: 0 });
    expect(focalFromClick(1, 1, { left: 0, top: 0, width: 0, height: 0 })).toEqual({ x: 0.5, y: 0.5 });
  });

  it("moves the focal point with the keyboard", () => {
    expect(focalFromKey({ x: 0.5, y: 0.5 }, "ArrowRight")).toEqual({ x: 0.55, y: 0.5 });
    expect(focalFromKey({ x: 0.5, y: 0.5 }, "ArrowUp", true)).toEqual({ x: 0.5, y: 0.49 });
    expect(focalFromKey({ x: 0.02, y: 0.5 }, "ArrowLeft")).toEqual({ x: 0, y: 0.5 });
    expect(focalFromKey({ x: 0.5, y: 0.5 }, "End")).toEqual({ x: 1, y: 0.5 });
    expect(focalFromKey({ x: 0.5, y: 0.5 }, "a")).toBeNull();
  });

  it("describes the focal point in words", () => {
    expect(focalWords(null)).toMatch(/Not set/);
    expect(focalWords({ x: 0.5, y: 0.5 })).toBe("Near the centre (50% across, 50% down).");
    expect(focalWords({ x: 0.1, y: 0.9 })).toBe("Near the bottom left (10% across, 90% down).");
  });

  it("describes where a file is used, with a link when there is an editor", () => {
    expect(describeUsage({ type: "media_library.video", id: 4, title: "Reel", field: "poster" })).toEqual({
      label: "Video",
      title: "Reel",
      where: "as the poster",
      href: "/dashboard/videos/4",
    });
    expect(describeUsage({ type: "portfolio.project", id: 2, title: "", field: "body" })).toMatchObject({
      title: "Untitled",
      where: "in the page content",
      href: "/dashboard/content/projects/2",
    });
    expect(describeUsage({ type: "shop.product_thing", id: 1, title: "X", field: "cover_image" })).toMatchObject({
      label: "Product thing",
      where: "as the cover image",
      href: null,
    });
  });

  it("reads filters from the address and builds the API query", () => {
    const f = readMediaFilters(new URL("http://x/dashboard/media?q=%20crew%20&kind=video&collection=3&missing_alt=true&page=2"));
    expect(f).toEqual({ q: "crew", kind: "video", collection: "3", missingAlt: true, page: 2 });
    expect(mediaApiQuery(f, 24)).toBe("search=crew&kind=video&collection=3&missing_alt=true&page=2&page_size=24");
    const bad = readMediaFilters(new URL("http://x/dashboard/media?kind=zip&collection=a&page=-1"));
    expect(bad).toEqual({ q: "", kind: "", collection: "", missingAlt: false, page: 1 });
  });

  it("builds library addresses, resetting the page when a filter changes", () => {
    const f = { q: "crew", kind: "", collection: "", missingAlt: false, page: 3 };
    expect(mediaHref(f, { kind: "image" })).toBe("/dashboard/media?q=crew&kind=image");
    expect(mediaHref(f, { page: 4 })).toBe("/dashboard/media?q=crew&page=4");
    expect(mediaHref({ q: "", kind: "", collection: "", missingAlt: false, page: 1 })).toBe("/dashboard/media");
  });

  it("finds the first error sentence in any DRF shape", () => {
    expect(firstMessage({ alt_text: ["Alt text is required."] })).toBe("Alt text is required.");
    expect(firstMessage({ focal_point: { x: ["Too big."] } })).toBe("Too big.");
    expect(firstMessage(null)).toBeUndefined();
  });

  it("formats durations and moves showreel items", () => {
    expect(duration(95)).toBe("1:35");
    expect(duration(3725)).toBe("1:02:05");
    expect(duration(null)).toBe("");
    expect(moveId([1, 2, 3], 2, "up")).toEqual([2, 1, 3]);
    expect(moveId([1, 2, 3], 3, "down")).toEqual([1, 2, 3]);
  });
});
