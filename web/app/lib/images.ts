import type { Image } from "~/lib/api/schemas";

/** Every rendition, smallest first, as an HTML srcset. */
export function buildSrcSet(image: Image): string {
  return [...image.renditions]
    .sort((a, b) => a.width - b.width)
    .map((r) => `${r.url} ${r.width}w`)
    .join(", ");
}

export function largestRendition(image: Image) {
  return image.renditions.reduce((best, r) => (r.width > best.width ? r : best));
}

/**
 * The editor's focal point as CSS object-position, so a crop keeps the
 * subject in frame on a phone and on a widescreen alike.
 */
export function objectPosition(image: Image): string {
  const fp = image.focal_point;
  if (!fp) return "50% 50%";
  const pct = (v: number) => `${Math.round(Math.min(1, Math.max(0, v)) * 100)}%`;
  return `${pct(fp.x)} ${pct(fp.y)}`;
}
