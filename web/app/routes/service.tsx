import { Link } from "react-router";

import type { Route } from "./+types/service";
import { ResponsiveImage } from "~/components/media/ResponsiveImage";
import { SmartLink } from "~/components/layout/SmartLink";
import { Blocks } from "~/components/page/Blocks";
import { ClosingCta } from "~/components/page/ClosingCta";
import { PageHero } from "~/components/page/PageHero";
import { ProjectCard } from "~/components/page/ProjectCard";
import { SectionHead } from "~/components/page/SectionHead";
import { QuoteCard } from "~/components/studio/QuoteCard";
import { apiGet } from "~/lib/api/client.server";
import { serviceDetailSchema, servicesSchema } from "~/lib/api/schemas";
import { buildMeta, imageUrl, orgRef, pageUrl } from "~/lib/seo";

export const handle = { navTone: "dark" };

export async function loader({ params }: Route.LoaderArgs) {
  const [service, all] = await Promise.all([
    apiGet(
      `/services/${encodeURIComponent(params.slug)}/`,
      serviceDetailSchema,
    ),
    apiGet("/services/", servicesSchema).catch(() => []),
  ]);
  return { service, others: all.filter((s) => s.slug !== service.slug) };
}

export function meta({ loaderData, matches, location }: Route.MetaArgs) {
  const service = loaderData?.service;
  if (!service)
    return buildMeta({ matches, location }, { fallbackTitle: "Service" });
  return buildMeta(
    { matches, location },
    {
      seo: service.seo,
      fallbackTitle: service.title,
      fallbackDescription: service.summary,
      image: service.cover,
      crumbs: [
        { name: "Services", path: "/services" },
        { name: service.title, path: `/services/${service.slug}` },
      ],
      schema: [
        {
          "@type": "Service",
          name: service.title,
          description: service.summary,
          serviceType: service.title,
          url: pageUrl(matches, `/services/${service.slug}`),
          image: imageUrl(matches, service.cover),
          provider: orgRef(matches),
          areaServed: { "@type": "Country", name: "Ghana" },
        },
      ],
    },
  );
}

export default function Service({ loaderData }: Route.ComponentProps) {
  const { service, others } = loaderData;
  const [lead, ...rest] = service.projects;

  return (
    <>
      <PageHero
        eyebrow="Service"
        title={service.title}
        sub={service.summary}
        actions={
          <>
            <SmartLink
              to={`/book?service=${service.slug}`}
              className="btn btn-lg btn-lime"
            >
              Book this service
            </SmartLink>
            {service.projects.length ? (
              <SmartLink
                to={`/portfolio?service=${service.slug}`}
                className="btn btn-lg btn-ghost text-white"
              >
                See the work
              </SmartLink>
            ) : null}
          </>
        }
        over={
          service.cover ? (
            <div className="frame">
              <ResponsiveImage
                image={service.cover}
                sizes="(min-width: 1240px) 1200px, 92vw"
                priority
                className="aspect-[16/9] w-full object-cover"
              />
            </div>
          ) : null
        }
      />

      {service.body.length ? (
        <section className="w mt-(--gap)" aria-label="About this service">
          <Blocks blocks={service.body} />
        </section>
      ) : null}

      {lead ? (
        <section
          className="w mt-(--gap)"
          aria-labelledby="service-work-heading"
        >
          <SectionHead
            eyebrow="Selected work"
            title={`${service.title} we have made`}
            id="service-work-heading"
            aside={
              <Link
                to={`/portfolio?service=${service.slug}`}
                className="btn btn-soft"
              >
                All {service.title.toLowerCase()} work
              </Link>
            }
          />
          <ul
            className="svc-work"
            data-count={Math.min(service.projects.length, 3)}
          >
            <li className="svc-work-lead">
              <ProjectCard
                project={lead}
                sizes="(min-width: 1024px) 760px, 92vw"
                tall={rest.length > 1}
              />
            </li>
            {rest.slice(0, 2).map((project) => (
              <li key={project.slug}>
                <ProjectCard
                  project={project}
                  sizes="(min-width: 1024px) 460px, 92vw"
                />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {service.testimonials.length ? (
        <section
          className="w mt-(--gap)"
          aria-labelledby="service-words-heading"
        >
          <SectionHead
            eyebrow="In their words"
            title="What clients say"
            id="service-words-heading"
          />
          <ul
            className={`grid gap-3 ${service.testimonials.length > 1 ? "lg:grid-cols-2" : ""}`}
          >
            {service.testimonials.map((t) => (
              <li key={t.author_name}>
                <QuoteCard t={t} large={service.testimonials.length === 1} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {others.length ? (
        <section
          className="w mt-(--gap)"
          aria-labelledby="other-services-heading"
        >
          <SectionHead
            eyebrow="Also from the studio"
            title="Other services"
            id="other-services-heading"
          />
          <ul className="svc-others">
            {others.map((s) => (
              <li key={s.slug}>
                <Link to={`/services/${s.slug}`} className="svc-other group">
                  {s.cover ? (
                    <ResponsiveImage
                      image={{ ...s.cover, alt: "" }}
                      sizes="64px"
                      className="size-16 shrink-0 rounded-2xl object-cover"
                    />
                  ) : (
                    <span
                      className="size-16 shrink-0 rounded-2xl bg-line"
                      aria-hidden="true"
                    />
                  )}
                  <span className="min-w-0 flex-1 font-medium leading-snug tracking-tight">
                    {s.title}
                  </span>
                  <span className="go" aria-hidden="true">
                    →
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <ClosingCta
        title={`Planning ${service.title.toLowerCase().startsWith("media") ? "a project" : "a shoot"}?`}
        text="Tell us the date, the place and the idea. We reply within one working day with a plan and a quote."
        secondary={{ label: "All services", href: "/services" }}
      />
    </>
  );
}
