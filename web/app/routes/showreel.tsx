import { Link } from "react-router";

import type { Route } from "./+types/showreel";
import { SmartLink } from "~/components/layout/SmartLink";
import { ResponsiveImage } from "~/components/media/ResponsiveImage";
import { VideoPlayer, formatDuration } from "~/components/media/VideoPlayer";
import { ClosingCta } from "~/components/page/ClosingCta";
import { PageHero } from "~/components/page/PageHero";
import { SectionHead } from "~/components/page/SectionHead";
import { Split } from "~/components/page/Split";
import { apiGet } from "~/lib/api/client.server";
import { servicesSchema, showreelSchema } from "~/lib/api/schemas";
import { BOOKING_CTA } from "~/lib/nav";
import { buildMeta } from "~/lib/seo";

export const handle = { navTone: "dark" };

export async function loader() {
  const [reels, services] = await Promise.all([
    apiGet("/showreel/", showreelSchema),
    // Only for the cover photos on the "Go deeper" cards; the page works without them.
    apiGet("/services/", servicesSchema).catch(() => []),
  ]);
  return { reels, services };
}

export function meta({ matches, location }: Route.MetaArgs) {
  return buildMeta(
    { matches, location },
    {
      fallbackTitle: "Showreel",
      fallbackDescription:
        "The films, broadcasts and moments Bezaleel Media Production has made, cut together. Press play.",
      crumbs: [{ name: "Showreel", path: "/showreel" }],
    },
  );
}

/**
 * Ways into the portfolio from the reel, filtered to the kind of work. Each
 * card shows the cover photo of its matching service, so changing that
 * service's cover in the dashboard changes the card too.
 */
const PATHS = [
  {
    title: "Films",
    text: "Commercials, brand stories and documentaries.",
    href: "/portfolio?medium=video",
    service: "videography",
  },
  {
    title: "Photography",
    text: "Portraits, ceremonies and campaigns.",
    href: "/portfolio?medium=photo",
    service: "photography",
  },
  {
    title: "Live broadcasts",
    text: "Concerts, conferences and services, streamed.",
    href: "/portfolio?service=live-streaming",
    service: "live-streaming",
  },
];

function minutes(seconds: number | null | undefined) {
  if (!seconds) return null;
  return seconds < 60
    ? `${Math.round(seconds)} seconds`
    : `${formatDuration(seconds)} minutes`;
}

export default function Showreel({ loaderData }: Route.ComponentProps) {
  const [main, ...more] = loaderData.reels;

  return (
    <>
      <PageHero
        eyebrow="Showreel"
        title="Showreel"
        sub="The films, broadcasts and moments we have made, cut together. Press play."
        actions={
          <>
            <SmartLink to="/portfolio" className="btn btn-lg btn-lime">
              See the work
            </SmartLink>
            <SmartLink
              to={BOOKING_CTA.href}
              className="btn btn-lg btn-ghost text-white"
            >
              {BOOKING_CTA.label}
            </SmartLink>
          </>
        }
        over={
          main ? (
            <div className="frame">
              <VideoPlayer video={main} priority />
            </div>
          ) : undefined
        }
      />

      {!main ? (
        <section className="w mt-(--gap)">
          <div className="card grid justify-items-start gap-4 p-[clamp(24px,4vw,56px)]">
            <p className="h3">The new reel is in the edit.</p>
            <p className="max-w-[44ch] text-fg-2">
              Until it is ready, the projects themselves tell the story.
            </p>
            <Link to="/portfolio" className="btn btn-ink mt-2">
              See the work
            </Link>
          </div>
        </section>
      ) : null}

      {more.map((video, i) => (
        <Split
          key={video.id}
          id={`reel-${video.id}`}
          eyebrow={`Reel ${String(i + 2).padStart(2, "0")}`}
          title={video.title}
          text={
            minutes(video.duration_seconds) ? (
              <p>Runs {minutes(video.duration_seconds)}.</p>
            ) : undefined
          }
          flip={i % 2 === 1}
          tone="bare"
          visual={
            <div className="w-full">
              <VideoPlayer
                video={video}
                sizes="(min-width: 1024px) 700px, 92vw"
              />
            </div>
          }
        />
      ))}

      <section className="w mt-(--gap)" aria-labelledby="paths-heading">
        <SectionHead
          eyebrow="Go deeper"
          title="Every clip has a whole story."
          id="paths-heading"
        />
        <ul className="grid gap-3 md:grid-cols-3">
          {PATHS.map((path) => {
            const cover = loaderData.services.find(
              (s) => s.slug === path.service,
            )?.cover;
            return (
              <li key={path.href}>
                <Link
                  to={path.href}
                  className={`card group flex h-full flex-col justify-between gap-10 p-[clamp(20px,2.4vw,32px)] ${
                    cover
                      ? "photo-card min-h-[clamp(280px,32vw,420px)] text-white"
                      : "min-h-[150px] md:min-h-[220px]"
                  }`}
                >
                  {cover ? (
                    <ResponsiveImage
                      image={cover}
                      sizes="(min-width: 768px) 32vw, 92vw"
                      className="photo-card-img"
                    />
                  ) : null}
                  {cover ? (
                    <>
                      <span
                        className="go relative z-10 self-end text-fg"
                        aria-hidden="true"
                      >
                        →
                      </span>
                      <span className="relative z-10 grid gap-3">
                        <span className="h3">{path.title}</span>
                        <span className="text-white/80">{path.text}</span>
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="flex items-start justify-between gap-4">
                        <span className="h3">{path.title}</span>
                        <span className="go" aria-hidden="true">
                          →
                        </span>
                      </span>
                      <span className="text-fg-2">{path.text}</span>
                    </>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      {loaderData.reels.some(
        (r) => r.provider === "file" && r.url.includes("wikimedia.org"),
      ) ? (
        <p className="w eb mt-8">
          Demo reels: openly licensed clips from Wikimedia Commons, credited in
          the site's asset declaration.
        </p>
      ) : null}

      <ClosingCta
        title="Want your story in the next reel?"
        secondary={{ label: "See the work", href: "/portfolio" }}
      />
    </>
  );
}
