import { Link } from "react-router";

import { ResponsiveImage } from "~/components/media/ResponsiveImage";
import type { Testimonial } from "~/lib/api/schemas";
import { trackCard } from "~/lib/analytics/events";

/** Who said it: name, then role and company in one line. */
export function byline(t: Testimonial): string {
  return [t.author_role, t.company].filter(Boolean).join(", ");
}

/** Initials for a testimonial without a photo. */
function initials(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
}

/** The author's photo, or their initials on a lime disc. */
export function QuoteAvatar({ t, size = 44 }: { t: Testimonial; size?: number }) {
  if (t.photo) {
    return (
      <ResponsiveImage
        image={{ ...t.photo, alt: "" }}
        sizes={`${size}px`}
        className="shrink-0 rounded-full object-cover"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      className="grid shrink-0 place-items-center rounded-full bg-lime font-mono text-[13px] text-ink"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      {initials(t.author_name)}
    </span>
  );
}

/** A testimonial on a grey card, with a link to its project if there is one. */
export function QuoteCard({ t, large = false }: { t: Testimonial; large?: boolean }) {
  return (
    <figure {...trackCard("testimonial", t.id)} className={`card flex h-full flex-col justify-between gap-8 p-[clamp(22px,2.6vw,36px)] ${large ? "lg:p-12" : ""}`}>
      <blockquote className={large ? "sub" : "text-[clamp(17px,1.4vw,20px)] leading-snug tracking-tight"}>
        <p>“{t.quote}”</p>
      </blockquote>
      <figcaption className="flex flex-wrap items-center gap-3">
        <QuoteAvatar t={t} />
        <span className="grid min-w-0 gap-0.5">
          <span className="font-medium">{t.author_name}</span>
          {byline(t) ? <span className="text-sm text-fg-2">{byline(t)}</span> : null}
        </span>
        {t.project_slug ? (
          <Link to={`/portfolio/${t.project_slug}`} className="ml-auto shrink-0 text-sm font-medium underline-offset-4 hover:underline">
            See the project
          </Link>
        ) : null}
      </figcaption>
    </figure>
  );
}
