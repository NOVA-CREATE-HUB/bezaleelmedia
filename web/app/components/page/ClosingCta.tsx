import { SmartLink } from "~/components/layout/SmartLink";
import { BOOKING_CTA } from "~/lib/nav";

/** The centred closing call to action at the foot of every inner page. */
export function ClosingCta({
  title = "Have a story to tell?",
  text = "Tell us about the project and we will come back with a plan and a quote.",
  secondary,
}: {
  title?: string;
  text?: string;
  secondary?: { label: string; href: string };
}) {
  return (
    <section className="w mt-(--gap) grid justify-items-center gap-[clamp(18px,2vw,28px)] text-center" aria-labelledby="closing-heading">
      <h2 id="closing-heading" className="h2 max-w-[16ch]">
        {title}
      </h2>
      <p className="sub max-w-[40ch] text-fg-2">{text}</p>
      <p className="mt-2 flex flex-wrap justify-center gap-3">
        <SmartLink to={BOOKING_CTA.href} className="btn btn-lg btn-lime" data-track="cta" data-track-location="closing">
          {BOOKING_CTA.label}
        </SmartLink>
        {secondary ? (
          <SmartLink to={secondary.href} className="btn btn-lg btn-soft" data-track="cta" data-track-location="closing">
            {secondary.label}
          </SmartLink>
        ) : null}
      </p>
    </section>
  );
}
