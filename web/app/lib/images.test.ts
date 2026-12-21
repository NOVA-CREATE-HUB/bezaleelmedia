import { describe, expect, it } from "vitest";

import type { Image } from "~/lib/api/schemas";
import { buildSrcSet, largestRendition, objectPosition } from "~/lib/images";

const image = (extra: Partial<Image> = {}): Image => ({
  id: 1,
  alt: "Crew lighting an interview",
  width: 4000,
  height: 2667,
  focal_point: null,
  renditions: [
    { width: 1200, url: "/m/1200.webp" },
    { width: 480, url: "/m/480.webp" },
    { width: 2400, url: "/m/2400.webp" },
  ],
  ...extra,
});

describe("buildSrcSet", () => {
  it("lists every rendition smallest first, whatever order the API sends", () => {
    expect(buildSrcSet(image())).toBe("/m/480.webp 480w, /m/1200.webp 1200w, /m/2400.webp 2400w");
  });
});

describe("largestRendition", () => {
  it("picks the widest file for share images", () => {
    expect(largestRendition(image()).url).toBe("/m/2400.webp");
  });
});

describe("objectPosition", () => {
  it("centres the crop when the editor set no focal point", () => {
    expect(objectPosition(image({ focal_point: null }))).toBe("50% 50%");
  });

  it("follows the focal point and keeps it inside the frame", () => {
    expect(objectPosition(image({ focal_point: { x: 0.25, y: 1.4 } }))).toBe("25% 100%");
  });
});
