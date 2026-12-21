import type { ComponentProps } from "react";

import type { Image } from "~/lib/api/schemas";
import { buildSrcSet, largestRendition, objectPosition } from "~/lib/images";

type Props = Omit<ComponentProps<"img">, "src" | "srcSet" | "alt" | "width" | "height"> & {
  image: Image;
  /** How wide the image shows at each screen size, e.g. "(min-width: 1024px) 50vw, 100vw". */
  sizes: string;
  /** Above the fold: load first. Everything else loads lazily. */
  priority?: boolean;
};

/**
 * Every CMS image goes through this: the right file per screen from the
 * renditions, the editor's alt text and focal point, intrinsic size to stop
 * layout shift, and a blurred placeholder while it loads.
 */
export function ResponsiveImage({ image, sizes, priority = false, style, ...rest }: Props) {
  return (
    <img
      src={largestRendition(image).url}
      srcSet={buildSrcSet(image)}
      sizes={sizes}
      alt={image.alt}
      width={image.width}
      height={image.height}
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : "auto"}
      decoding="async"
      style={{
        objectPosition: objectPosition(image),
        backgroundImage: image.placeholder ? `url(${image.placeholder})` : undefined,
        backgroundSize: "cover",
        ...style,
      }}
      {...rest}
    />
  );
}
