import type { Image } from "~/lib/api/schemas";
import { kindLabel } from "~/lib/dashboard/media";
import { buildSrcSet, objectPosition } from "~/lib/images";

/*
 * A library tile's picture: the image's smallest renditions, cropped around
 * its focal point, or a labelled tile for documents and video files. Always
 * inside a link or card that names the file, so the picture itself is
 * decorative (alt="").
 */
export function MediaThumb({ image, kind, sizes = "(min-width: 1024px) 240px, 45vw" }: { image: Image | null; kind: string; sizes?: string }) {
  if (image) {
    return (
      <img
        className="media-thumb"
        src={image.renditions[0]?.url}
        srcSet={buildSrcSet(image)}
        sizes={sizes}
        alt=""
        width={image.width}
        height={image.height}
        loading="lazy"
        decoding="async"
        style={{
          objectPosition: objectPosition(image),
          backgroundImage: image.placeholder ? `url(${image.placeholder})` : undefined,
        }}
      />
    );
  }
  return (
    <span className="media-thumb media-thumb-file" aria-hidden="true">
      <span className="eb">{kind === "image" ? "Processing" : kindLabel(kind)}</span>
    </span>
  );
}
