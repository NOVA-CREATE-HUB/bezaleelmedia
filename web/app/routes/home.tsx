import type { Route } from "./+types/home";
import { SmartLink } from "~/components/layout/SmartLink";
import { ResponsiveImage } from "~/components/media/ResponsiveImage";
import { apiGet } from "~/lib/api/client.server";
import { homeSchema } from "~/lib/api/schemas";
import { siteFromMatches } from "~/lib/root-data";
import { buildMeta } from "~/lib/seo";

export async function loader() {
  return { home: await apiGet("/home/", homeSchema) };
}

export function meta({ loaderData, matches }: Route.MetaArgs) {
  return buildMeta({ site: siteFromMatches(matches), seo: loaderData?.home.seo });
}

export default function Home({ loaderData }: Route.ComponentProps) {
  const { hero, headings, featured_services } = loaderData.home;

  return (
    <>
      <section aria-labelledby="hero-heading" className="frame flex flex-col gap-8 pt-[clamp(3rem,8vw,8rem)]">
        <h1 id="hero-heading" className="max-w-[16ch] font-display text-display text-balance">
          {hero.heading}
        </h1>
        {hero.subheading ? <p className="max-w-2xl text-lead text-muted">{hero.subheading}</p> : null}
        {hero.cta || hero.secondary_cta ? (
          <p className="flex flex-wrap gap-3">
            {hero.cta ? (
              <SmartLink
                to={hero.cta.href}
                className="label inline-block rounded-full bg-bone px-6 py-4 text-ink transition-colors duration-300 ease-out-soft hover:bg-safelight"
              >
                {hero.cta.label}
              </SmartLink>
            ) : null}
            {hero.secondary_cta ? (
              <SmartLink
                to={hero.secondary_cta.href}
                className="label inline-block rounded-full border border-line px-6 py-4 transition-colors duration-300 ease-out-soft hover:border-bone"
              >
                {hero.secondary_cta.label}
              </SmartLink>
            ) : null}
          </p>
        ) : null}
        {hero.poster ? (
          <ResponsiveImage
            image={hero.poster}
            sizes="100vw"
            priority
            className="mt-8 aspect-[2.39/1] w-full rounded-[clamp(0.75rem,1.6vw,1.5rem)] object-cover"
          />
        ) : null}
      </section>

      {featured_services.length ? (
        <section aria-labelledby="services-heading" className="frame mt-(--section-gap)">
          <h2 id="services-heading" className="label mb-4 text-muted">
            {headings.services || "What we make"}
          </h2>
          {headings.services_intro ? <p className="mb-10 max-w-2xl text-lead text-muted">{headings.services_intro}</p> : null}
          <ol className="border-t border-line">
            {featured_services.map((service, i) => (
              <li key={service.slug} className="border-b border-line">
                <SmartLink
                  to={`/services/${service.slug}`}
                  className="group grid gap-2 py-6 transition-colors duration-300 ease-out-soft hover:text-safelight md:grid-cols-[4rem_1fr_1fr] md:items-baseline md:gap-8"
                >
                  <span className="label text-muted" aria-hidden="true">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span className="font-display text-title">{service.title}</span>
                  <span className="text-muted">{service.summary}</span>
                </SmartLink>
              </li>
            ))}
          </ol>
        </section>
      ) : null}
    </>
  );
}
