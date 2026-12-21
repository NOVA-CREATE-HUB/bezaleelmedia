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
      <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
        {kind === "video" ? (
          <>
            <rect x="3.5" y="6.5" width="12" height="11" rx="2.5" />
            <path d="M15.5 10.5l5-3v9l-5-3" />
          </>
        ) : kind === "image" ? (
          <>
            <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" />
            <circle cx="9" cy="10" r="1.8" />
            <path d="M20.5 15.5l-5-5-9 9" />
          </>
        ) : (
          <>
            <path d="M6.5 3.5h7l4 4v13h-11z" />
            <path d="M13.5 3.5v4h4" />
            <path d="M9 12.5h6M9 16h6" />
          </>
        )}
      </svg>
      <span className="media-thumb-file-label">{kind === "image" ? "Processing" : kindLabel(kind)}</span>
    </span>
  );
}
