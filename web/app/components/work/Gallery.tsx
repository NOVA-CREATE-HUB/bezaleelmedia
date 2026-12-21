import { useEffect, useRef, useState } from "react";

import { ResponsiveImage } from "~/components/media/ResponsiveImage";
import type { Image } from "~/lib/api/schemas";

/**
 * A project's photographs in columns at their own proportions, each opening
 * full size in a dialog. The dialog is a native <dialog>: Escape closes it,
 * focus stays inside and returns to the photo that opened it. Arrow keys and
 * the buttons move between photos.
 */
export function Gallery({ images, title }: { images: Image[]; title: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const closer = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState<number | null>(null);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open !== null && !d.open) {
      d.showModal();
      // showModal focuses the first button (Previous); start on Close instead.
      closer.current?.focus();
    }
    if (open === null && d.open) d.close();
  }, [open]);

  const step = (by: number) => setOpen((i) => (i === null ? i : (i + by + images.length) % images.length));
  const current = open === null ? null : images[open];

  return (
    <>
      <ul className="work-gallery">
        {images.map((image, i) => (
          <li key={`${image.id}-${i}`}>
            <button
              type="button"
              className="work-gallery-item group"
              data-track="gallery"
              onClick={(e) => {
                opener.current = e.currentTarget;
                setOpen(i);
              }}
            >
              <ResponsiveImage image={image} sizes="(min-width: 1024px) 440px, (min-width: 640px) 50vw, 100vw" className="w-full" />
              <span className="sr-only">
                Open photo {i + 1} of {images.length} full size
              </span>
            </button>
          </li>
        ))}
      </ul>

      <dialog
        ref={dialog}
        className="work-lightbox"
        aria-label={`${title}: photo ${open === null ? "" : open + 1} of ${images.length}`}
        onClose={() => {
          setOpen(null);
          opener.current?.focus();
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") step(1);
          if (e.key === "ArrowLeft") step(-1);
        }}
        onClick={(e) => {
          // A click on the backdrop (the dialog itself, not its contents) closes it.
          if (e.target === e.currentTarget) setOpen(null);
        }}
      >
        {current ? (
          <figure className="work-lightbox-figure">
            <ResponsiveImage key={open} image={current} sizes="92vw" priority className="work-lightbox-img" />
            <figcaption className="flex items-center justify-between gap-4 text-white">
              <span className="eb !text-white/70">
                {open! + 1} / {images.length}
                {current.credit ? ` · ${current.credit}` : ""}
              </span>
              <span className="flex gap-2">
                {images.length > 1 ? (
                  <>
                    <button type="button" className="btn btn-ghost !h-10 text-white" onClick={() => step(-1)}>
                      ← <span className="sr-only">Previous photo</span>
                    </button>
                    <button type="button" className="btn btn-ghost !h-10 text-white" onClick={() => step(1)}>
                      → <span className="sr-only">Next photo</span>
                    </button>
                  </>
                ) : null}
                <button ref={closer} type="button" className="btn btn-lime !h-10" onClick={() => setOpen(null)}>
                  Close
                </button>
              </span>
            </figcaption>
          </figure>
        ) : null}
      </dialog>
    </>
  );
}
