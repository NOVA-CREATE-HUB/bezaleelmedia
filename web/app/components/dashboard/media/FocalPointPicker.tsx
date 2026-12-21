import { useState } from "react";

import type { Image } from "~/lib/api/schemas";
import { focalCss, focalFromClick, focalFromKey, focalWords, type Focal } from "~/lib/dashboard/media";
import { buildSrcSet, largestRendition } from "~/lib/images";

/*
 * Pick the part of a picture that must stay in frame when it is cropped.
 * Click or tap the picture, or focus it and use the arrow keys (Shift for
 * small steps). The point travels with the form as focal_x / focal_y, and
 * three crops underneath show what a phone, a wide banner and a square card
 * will keep.
 */
export function FocalPointPicker({ image, initial }: { image: Image; initial: Focal | null }) {
  const [focal, setFocal] = useState<Focal | null>(initial);
  const shown = focal ?? { x: 0.5, y: 0.5 };
  const src = largestRendition(image).url;
  const srcSet = buildSrcSet(image);

  return (
    <div className="grid gap-3">
      <div className="media-focal-frame">
        <img src={src} srcSet={srcSet} sizes="(min-width: 1024px) 40vw, 92vw" alt={image.alt} width={image.width} height={image.height} draggable={false} />
        {/* The whole picture is one button: click to place the point, arrow keys to move it. */}
        <button
          type="button"
          className="media-focal-target"
          aria-label="Focal point. Click the picture, or use the arrow keys to move the point."
          aria-describedby="media-focal-words"
          onClick={(e) => setFocal(focalFromClick(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect()))}
          onKeyDown={(e) => {
            const next = focalFromKey(shown, e.key, e.shiftKey);
            if (next) {
              e.preventDefault();
              setFocal(next);
            }
          }}
        >
          <span className="media-focal-dot" data-unset={focal ? undefined : true} style={{ left: `${shown.x * 100}%`, top: `${shown.y * 100}%` }} />
        </button>
      </div>
      <p id="media-focal-words" className="text-sm text-fg-2" aria-live="polite">
        {focalWords(focal)}
      </p>
      <input type="hidden" name="focal_x" value={focal ? String(focal.x) : ""} />
      <input type="hidden" name="focal_y" value={focal ? String(focal.y) : ""} />
      {focal ? (
        <p>
          <button type="button" className="btn btn-ghost" onClick={() => setFocal(null)}>
            Clear the focal point
          </button>
        </p>
      ) : null}

      <div className="media-focal-crops" aria-hidden="true">
        {[
          ["Phone", "media-focal-crop-tall"],
          ["Banner", "media-focal-crop-wide"],
          ["Card", "media-focal-crop-square"],
        ].map(([label, cls]) => (
          <figure key={label} className="grid gap-1.5">
            <img src={image.renditions[0]?.url} srcSet={srcSet} sizes="160px" alt="" className={`media-focal-crop ${cls}`} style={{ objectPosition: focalCss(focal) }} />
            <figcaption className="eb">{label}</figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
}
