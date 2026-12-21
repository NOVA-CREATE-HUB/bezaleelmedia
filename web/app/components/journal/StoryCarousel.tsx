import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router";

import {
  DemoTag,
  formatDate,
  readingTime,
} from "~/components/journal/PostMeta";
import { ResponsiveImage } from "~/components/media/ResponsiveImage";
import type { PostCard } from "~/lib/api/schemas";

const INTERVAL_MS = 6000;

/**
 * "From the studio": the journal as a carousel. The current story sits large in the
 * middle with its excerpt; the stories either side peek in and can be clicked to bring
 * them forward. It advances on its own, but pauses while hovered or focused, when the
 * tab is hidden, and never moves for people who prefer reduced motion.
 */
export function StoryCarousel({
  posts,
  start = 0,
  heading,
  eyebrow,
}: {
  posts: PostCard[];
  start?: number;
  heading: string;
  eyebrow: string;
}) {
  const count = posts.length;
  const [index, setIndex] = useState(() =>
    Math.min(start, Math.max(count - 1, 0)),
  );
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(true); // server render: assume still until we know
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
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible")
        setIndex((i) => (i + 1) % count);
    }, INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [count, paused, reduced]);

  if (!count) return null;
  const current = posts[index];
  const prev = count > 2 ? posts[(index - 1 + count) % count] : null;
  const next = count > 1 ? posts[(index + 1) % count] : null;

  return (
    <section
      ref={rootRef}
      className="w mt-(--gap)"
      aria-roledescription="carousel"
      aria-labelledby="more-heading"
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
          <p className="eb story-eyebrow">{eyebrow}</p>
          <h2 id="more-heading" className="h2 max-w-[16ch]">
            {heading}
          </h2>
        </div>
        {count > 1 ? (
          <div className="story-controls">
            <div
              className="story-dots"
              role="group"
              aria-label="Choose a story"
            >
              {posts.map((post, i) => (
                <button
                  key={post.slug}
                  type="button"
                  className="story-dot"
                  aria-label={`Story ${i + 1} of ${count}: ${post.title}`}
                  aria-current={i === index ? "true" : undefined}
                  onClick={() => go(i)}
                />
              ))}
            </div>
            <button
              type="button"
              className="story-arrow"
              aria-label="Previous story"
              onClick={() => go(index - 1)}
            >
              ‹
            </button>
            <button
              type="button"
              className="story-arrow"
              aria-label="Next story"
              onClick={() => go(index + 1)}
            >
              ›
            </button>
          </div>
        ) : null}
      </div>

      <div className="story-track" data-sides={prev ? "2" : next ? "1" : "0"}>
        {prev ? (
          <SideCard post={prev} onSelect={() => go(index - 1)} />
        ) : (
          <span className="story-spacer" aria-hidden="true" />
        )}

        <article
          key={current.slug}
          className="story-main"
          aria-roledescription="slide"
          aria-label={`${index + 1} of ${count}`}
        >
          <Link
            to={`/journal/${current.slug}`}
            className="story-main-link group"
          >
            <span
              className="story-main-photo"
              data-empty={current.cover ? undefined : ""}
            >
              {current.cover ? (
                <ResponsiveImage
                  image={{ ...current.cover, alt: "" }}
                  sizes="(min-width: 1024px) 760px, 92vw"
                  className="photo-card-img"
                />
              ) : null}
              <span className="story-chip">
                <time dateTime={current.published_at}>
                  {formatDate(current.published_at)}
                </time>
                {current.reading_minutes ? (
                  <span>{readingTime(current.reading_minutes)}</span>
                ) : null}
              </span>
            </span>
            <span className="story-main-panel">
              <span className="grid content-start gap-3">
                <span className="story-main-title">{current.title}</span>
                {current.is_demo ? (
                  <span className="justify-self-start">
                    <DemoTag dark />
                  </span>
                ) : null}
              </span>
              <span className="grid content-start gap-4">
                <span className="text-d-fg-2">{current.excerpt}</span>
                <span className="story-read">Read the story →</span>
              </span>
            </span>
          </Link>
        </article>

        {next ? (
          <SideCard post={next} onSelect={() => go(index + 1)} />
        ) : (
          <span className="story-spacer" aria-hidden="true" />
        )}
      </div>

      <p className="sr-only" aria-live={paused || reduced ? "polite" : "off"}>
        Showing story {index + 1} of {count}: {current.title}
      </p>
    </section>
  );
}

function SideCard({
  post,
  onSelect,
}: {
  post: PostCard;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      className="story-side group"
      onClick={onSelect}
      aria-label={`Show story: ${post.title}`}
    >
      {post.cover ? (
        <ResponsiveImage
          image={{ ...post.cover, alt: "" }}
          sizes="320px"
          className="photo-card-img"
        />
      ) : null}
      <span className="story-side-title">{post.title}</span>
    </button>
  );
}
