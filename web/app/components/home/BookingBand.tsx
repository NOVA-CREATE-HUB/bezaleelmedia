import { ResponsiveImage } from "~/components/media/ResponsiveImage";
import { SmartLink } from "~/components/layout/SmartLink";
import type { Image } from "~/lib/api/schemas";
import { BOOKING_CTA } from "~/lib/nav";

/**
 * Shown until the CMS sends a booking photo of its own: an openly licensed
 * demo still of a crew on set (credited in public/demo/CREDITS.txt).
 */
const DEMO_PHOTO: Image = {
  "id": 203,
  "alt": "A film crew on an indoor set, with a camera operator behind a camera on a tripod and a boom microphone overhead",
  "width": 1600,
  "height": 1067,
  "focal_point": {
    "x": 0.35,
    "y": 0.45
  },
  "renditions": [
    {
      "width": 480,
      "url": "/demo/crew-480.webp"
    },
    {
      "width": 800,
      "url": "/demo/crew-800.webp"
    },
    {
      "width": 1200,
      "url": "/demo/crew-1200.webp"
    },
    {
      "width": 1600,
      "url": "/demo/crew-1600.webp"
    }
  ],
  "placeholder": "data:image/webp;base64,UklGRnAAAABXRUJQVlA4IGQAAABwBACdASoYABAAPu1kqk2ppaQiMAgBMB2JZACdMoR3AB/0TkmxGjnYvZSYAAD+7CTSIXV1tLDTwGDKkKwkFpsp8SBiaQdMSZOpqbVorKdSpcWr9+e/tsbeJd4x8X0Z/CnongAA",
  "caption": null,
  "credit": "FridayFilmboy, CC BY-SA 4.0, Wikimedia Commons"
};

/**
 * The home page's closing call to booking: a crew photo across the card,
 * the question large at the bottom left, the next step beside it.
 */
export function BookingBand({
  title,
  text,
  image,
}: {
  title: string;
  text?: string | null;
  image?: Image | null;
}) {
  return (
    <section className="w mt-(--gap)" aria-labelledby="booking-heading">
      <div className="photo-card book-band rounded-[var(--radius-sheet)]">
        <ResponsiveImage image={image ?? DEMO_PHOTO} sizes="(min-width: 1440px) 1360px, 100vw" className="photo-card-img" />
        <div className="relative z-10 grid gap-[clamp(20px,3vw,40px)] lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-end">
          <h2 id="booking-heading" className="h2 max-w-[14ch] text-white">
            {title}
          </h2>
          <div className="grid justify-items-start gap-5">
            {text ? <p className="max-w-[36ch] text-[clamp(16px,1.3vw,19px)] leading-normal text-white/80">{text}</p> : null}
            <p className="flex flex-wrap gap-3">
              <SmartLink to={BOOKING_CTA.href} className="btn btn-lg btn-lime" data-track="cta" data-track-location="booking-band">
                {BOOKING_CTA.label}
              </SmartLink>
              <SmartLink to="/portfolio" className="btn btn-lg book-band-ghost" data-track="cta" data-track-location="booking-band">
                See the work
              </SmartLink>
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
