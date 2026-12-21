import { Fragment, type CSSProperties } from "react";

import type { Route } from "./+types/home";
import { FeaturedShowcase } from "~/components/home/FeaturedShowcase";
import { HangingTiles } from "~/components/home/HangingTiles";
import { TestimonialFeature } from "~/components/home/TestimonialFeature";
import { ResponsiveImage } from "~/components/media/ResponsiveImage";
import { SmartLink } from "~/components/layout/SmartLink";
import { apiGet } from "~/lib/api/client.server";
import { homeSchema } from "~/lib/api/schemas";
import { BOOKING_CTA } from "~/lib/nav";
import { siteFromMatches } from "~/lib/root-data";
import { buildMeta } from "~/lib/seo";

/** The page opens on the dark hero, so the navigation starts light-on-dark. */
export const handle = { navTone: "dark" };

export async function loader() {
  return { home: await apiGet("/home/", homeSchema) };
}

export function meta({ loaderData, matches }: Route.MetaArgs) {
  return buildMeta({ site: siteFromMatches(matches), seo: loaderData?.home.seo });
}

export default function Home({ loaderData }: Route.ComponentProps) {
  const { hero, headings, featured_services, featured_projects, testimonials } = loaderData.home;
  const words = hero.heading.split(/\s+/);

  return (
    <>
      <section className="hero" data-nav-tone="dark" aria-labelledby="hero-heading">
        <HangingTiles />
        <div className="w relative grid justify-items-center">
          <h1 id="hero-heading" className="h1 rise max-w-[14ch]">
            {words.map((word, i) => (
              <Fragment key={i}>
                <span style={{ "--i": i } as CSSProperties}>{word}</span>
                {i < words.length - 1 ? " " : null}
              </Fragment>
            ))}
          </h1>
          {hero.subheading ? <p className="sub mt-[clamp(18px,2.2vw,32px)] max-w-[38ch]">{hero.subheading}</p> : null}
          {hero.cta || hero.secondary_cta ? (
            <p className="mt-[clamp(26px,2.8vw,40px)] flex flex-wrap justify-center gap-3">
              {hero.cta ? (
                <SmartLink to={hero.cta.href} className="btn btn-lg btn-lime">
                  {hero.cta.label}
                </SmartLink>
              ) : null}
              {hero.secondary_cta ? (
                <SmartLink to={hero.secondary_cta.href} className="btn btn-lg btn-ghost text-white">
                  {hero.secondary_cta.label}
                </SmartLink>
              ) : null}
            </p>
          ) : null}
        </div>
      </section>

      <FeaturedShowcase
        project={featured_projects.find((p) => p.cover)}
        heading={headings.work || "Every frame made for the people in it."}
        intro={headings.work_intro}
      />

      {featured_services.length ? (
        <section className="w mt-(--gap)" aria-labelledby="services-heading">
          <div className="mb-[clamp(28px,3.4vw,52px)] flex flex-wrap items-end justify-between gap-x-6 gap-y-5">
            <div className="grid gap-[clamp(12px,1.4vw,20px)]">
              <p className="eb">Services</p>
              <h2 id="services-heading" className="h2 max-w-[16ch]">
                {headings.services || "What we make"}
              </h2>
            </div>
            {headings.services_intro ? <p className="max-w-md text-fg-2">{headings.services_intro}</p> : null}
          </div>

          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {featured_services.map((service, i) => (
              <li key={service.slug} className={i === 0 ? "sm:col-span-2 lg:col-span-1 lg:row-span-2" : undefined}>
                {service.cover ? (
                  // A service with a cover photo shows it full bleed, text over a scrim.
                  <SmartLink
                    to={`/services/${service.slug}`}
                    className="card photo-card group flex h-full min-h-[clamp(320px,42vw,560px)] flex-col justify-between gap-8 p-[clamp(20px,2.4vw,32px)]"
                  >
                    <ResponsiveImage
                      image={service.cover}
                      sizes="(min-width: 1024px) 460px, (min-width: 640px) 92vw, 100vw"
                      className="photo-card-img"
                    />
                    <span className="eb relative z-10 !text-white/80">{String(i + 1).padStart(2, "0")}</span>
                    <span className="relative z-10 grid gap-3 text-white">
                      <span className="h3">{service.title}</span>
                      <span className="text-white/80">{service.summary}</span>
                    </span>
                  </SmartLink>
                ) : (
                  <SmartLink
                    to={`/services/${service.slug}`}
                    className="card group flex h-full min-h-[clamp(180px,20vw,260px)] flex-col justify-between gap-8 p-[clamp(20px,2.4vw,32px)] transition-colors duration-300 hover:bg-line"
                  >
                    <span className="eb">{String(i + 1).padStart(2, "0")}</span>
                    <span className="grid gap-3">
                      <span className="h3">{service.title}</span>
                      <span className="text-fg-2">{service.summary}</span>
                    </span>
                  </SmartLink>
                )}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {testimonials[0] ? <TestimonialFeature testimonial={testimonials[0]} heading={headings.testimonials} /> : null}

      <section className="w mt-(--gap)" aria-labelledby="booking-heading">
        <div className="hero !min-h-0 rounded-[var(--radius-sheet)] !py-[clamp(64px,9vw,140px)]">
          <div className="grid justify-items-center gap-[clamp(18px,2.2vw,32px)] px-4">
            <p className="eb !text-d-fg-2">Book a project</p>
            <h2 id="booking-heading" className="h2 max-w-[18ch]">
              {headings.booking_cta || "Have a story to tell?"}
            </h2>
            {headings.booking_cta_text ? <p className="sub max-w-[40ch]">{headings.booking_cta_text}</p> : null}
            <SmartLink to={BOOKING_CTA.href} className="btn btn-lg btn-lime mt-2">
              {BOOKING_CTA.label}
            </SmartLink>
          </div>
        </div>
      </section>
    </>
  );
}
