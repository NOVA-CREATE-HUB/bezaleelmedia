import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router";

import { ResponsiveImage } from "~/components/media/ResponsiveImage";
import type { Testimonial } from "~/lib/api/schemas";
import { trackCard } from "~/lib/analytics/events";

const INTERVAL_MS = 8000;

function initials(name: string): string {
  const words = name
    .replace(/\(demo\)/i, "")
    .trim()
    .split(/\s+/);
  return (
    (words[0]?.[0] ?? "") +
    (words.length > 1 ? (words[words.length - 1]?.[0] ?? "") : "")
  );
}

/**
 * Clients' words, one at a time, on a dark stage: their portrait (or a monogram when there
 * is no photo), the quote large, and a row of every client to jump between them. It moves
 * on by itself, pausing while hovered or focused, and stays still for reduced motion.
 */
export function TestimonialFeature({
  testimonials,
  heading,
}: {
  testimonials: Testimonial[];
  heading?: string | null;
}) {
  const count = testimonials.length;
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(true);
  const rootRef = useRef<HTMLElement>(null);
  const go = useCallback(
    (to: number) => setIndex(((to % count) + count) % count),
    [count],
  );

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (count < 2 || paused || reduced) return;
    const timer = window.setTimeout(() => {
      if (document.visibilityState === "visible")
        setIndex((i) => (i + 1) % count);
    }, INTERVAL_MS);
    return () => window.clearTimeout(timer);
  }, [count, paused, reduced, index]);

  if (!count) return null;
  const t = testimonials[index];
  const role = [t.author_role, t.company].filter(Boolean).join(", ");
  const moving = count > 1 && !paused && !reduced;

  return (
    <section
      ref={rootRef}
      className="w mt-(--gap)"
      aria-labelledby="testimonial-heading"
      aria-roledescription={count > 1 ? "carousel" : undefined}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={(e) => {
        if (!rootRef.current?.contains(e.relatedTarget as Node | null))
          setPaused(false);
      }}
    >
      <div className="story-head">
        <div className="grid gap-[clamp(12px,1.4vw,20px)]">
          <p className="eb story-eyebrow">Testimonials</p>
          <h2 id="testimonial-heading" className="h2 max-w-[16ch]">
            {heading || "In their words"}
          </h2>
        </div>
        {count > 1 ? (
          <div className="story-controls">
            <span className="quote-count" aria-hidden="true">
              {String(index + 1).padStart(2, "0")} /{" "}
              {String(count).padStart(2, "0")}
            </span>
            <button
              type="button"
              className="story-arrow"
              aria-label="Previous testimonial"
              onClick={() => go(index - 1)}
            >
              ‹
            </button>
            <button
              type="button"
              className="story-arrow"
              aria-label="Next testimonial"
              onClick={() => go(index + 1)}
            >
              ›
            </button>
          </div>
        ) : null}
      </div>

      <div className="quote-stage">
        <figure
          {...trackCard("testimonial", t.id, index)}
          key={index}
          className="quote-slide"
          aria-roledescription={count > 1 ? "slide" : undefined}
          aria-label={`${index + 1} of ${count}`}
        >
          <div className="quote-portrait">
            {t.photo ? (
              <ResponsiveImage
                image={t.photo}
                sizes="(min-width: 768px) 36vw, 100vw"
                className="photo-card-img"
              />
            ) : (
              <span className="quote-monogram" aria-hidden="true">
                {initials(t.author_name)}
              </span>
            )}
            {t.company ? (
              <span className="quote-company">{t.company}</span>
            ) : null}
          </div>

          <div className="quote-body">
            <span className="quote-mark" aria-hidden="true">
              “
            </span>
            <blockquote className="quote-text">
              <p>{t.quote}</p>
            </blockquote>
            <figcaption className="quote-caption">
              <span className="grid gap-1">
                <span className="font-medium text-white">{t.author_name}</span>
                {role ? <span className="text-d-fg-2">{role}</span> : null}
              </span>
              {t.project_slug ? (
                <Link
                  to={`/portfolio/${t.project_slug}`}
                  className="story-read"
                >
                  See the project →
                </Link>
              ) : null}
            </figcaption>
          </div>
        </figure>

        {count > 1 ? (
          <div className="quote-foot">
            <div className="quote-progress" aria-hidden="true">
              <span
                key={`${index}-${moving}`}
                className="quote-progress-bar"
                data-moving={moving ? "" : undefined}
                style={{ animationDuration: `${INTERVAL_MS}ms` }}
              />
            </div>
            <div
              className="quote-people"
              role="group"
              aria-label="Choose a testimonial"
            >
              {testimonials.map((item, i) => (
                <button
                  key={`${item.author_name}-${i}`}
                  type="button"
                  className="quote-person"
                  aria-current={i === index ? "true" : undefined}
                  aria-label={`Testimonial from ${item.author_name}`}
                  onClick={() => go(i)}
                >
                  <span className="quote-avatar">
                    {item.photo ? (
                      <ResponsiveImage
                        image={{ ...item.photo, alt: "" }}
                        sizes="40px"
                        className="photo-card-img"
                      />
                    ) : (
                      initials(item.author_name)
                    )}
                  </span>
                  <span className="quote-person-name">
                    {item.author_name.replace(/\s*\(demo\)/i, "")}
                  </span>
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </div>

      <p className="sr-only" aria-live={paused || reduced ? "polite" : "off"}>
        Testimonial {index + 1} of {count} from {t.author_name}
      </p>
    </section>
  );
}
