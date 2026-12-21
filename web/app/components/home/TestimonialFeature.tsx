import { ResponsiveImage } from "~/components/media/ResponsiveImage";
import type { Testimonial } from "~/lib/api/schemas";
import { trackCard } from "~/lib/analytics/events";

/** One client's words, large, beside their portrait. From the CMS testimonials. */
export function TestimonialFeature({ testimonial, heading }: { testimonial: Testimonial; heading?: string | null }) {
  const { quote, author_name, author_role, company, photo } = testimonial;
  const role = [author_role, company].filter(Boolean).join(", ");

  return (
    <section className="w mt-(--gap)" aria-labelledby="testimonial-heading">
      <p className="eb mb-[clamp(20px,2.4vw,36px)]" id="testimonial-heading">
        {heading || "In their words"}
      </p>
      <figure {...trackCard("testimonial", testimonial.id)} className="grid items-end gap-[clamp(24px,4vw,72px)] md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        {photo ? (
          <div className="relative aspect-square max-w-[520px] sm:aspect-[4/5] overflow-hidden rounded-[var(--radius-card)] bg-panel md:max-w-none">
            <ResponsiveImage
              image={photo}
              sizes="(min-width: 768px) 40vw, 100vw"
              className="absolute inset-0 h-full w-full object-cover"
            />
          </div>
        ) : null}
        <div className="grid gap-[clamp(20px,2.6vw,40px)] pb-2">
          <blockquote className="text-[clamp(26px,3.4vw,52px)] leading-[1.12] font-medium tracking-[-0.035em] text-balance">
            <p>“{quote}”</p>
          </blockquote>
          <figcaption className="grid gap-1">
            <span className="font-medium">{author_name}</span>
            {role ? <span className="text-fg-2">{role}</span> : null}
          </figcaption>
        </div>
      </figure>
    </section>
  );
}
