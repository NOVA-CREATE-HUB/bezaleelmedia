import { Link } from "react-router";

import type { Route } from "./+types/clients";
import { ResponsiveImage } from "~/components/media/ResponsiveImage";
import { SmartLink } from "~/components/layout/SmartLink";
import { ClosingCta } from "~/components/page/ClosingCta";
import { PageHero } from "~/components/page/PageHero";
import { SectionHead } from "~/components/page/SectionHead";
import { QuoteCard, byline } from "~/components/studio/QuoteCard";
import { apiGet } from "~/lib/api/client.server";
import {
  clientsPageSchema,
  projectsPageSchema,
  type Image,
} from "~/lib/api/schemas";
import { BOOKING_CTA } from "~/lib/nav";
import { buildMeta } from "~/lib/seo";

export const handle = { navTone: "dark" };

export async function loader() {
  const [page, work] = await Promise.all([
    apiGet("/clients/", clientsPageSchema),
    // Each client's card shows a photo from the work we made for them.
    apiGet("/projects/?page_size=50", projectsPageSchema).catch(() => null),
  ]);
  const workFor: Record<string, { slug: string; title: string; cover: Image }> =
    {};
  for (const project of work?.results ?? []) {
    const name = project.client?.name ?? project.client_name;
    if (name && project.cover && !workFor[name])
      workFor[name] = {
        slug: project.slug,
        title: project.title,
        cover: project.cover,
      };
  }
  return { ...page, workFor };
}

export function meta({ matches, location }: Route.MetaArgs) {
  return buildMeta(
    { matches, location },
    {
      fallbackTitle: "Clients and testimonials",
      fallbackDescription:
        "Families, festivals, founders and public figures who trusted Bezaleel Media Production with their story, in their own words.",
      crumbs: [{ name: "Clients", path: "/clients" }],
    },
  );
}

export default function Clients({ loaderData }: Route.ComponentProps) {
  const { clients, testimonials, workFor } = loaderData;
  // The quote with a face leads; the rest follow below.
  const featured = testimonials.find((t) => t.photo) ?? testimonials[0];
  const others = testimonials.filter((t) => t !== featured);
  const anyDemo =
    clients.some((c) => c.is_demo) || testimonials.some((t) => t.is_demo);

  return (
    <>
      <PageHero
        eyebrow="Clients"
        title="Clients and testimonials"
        sub="Families, festivals, founders and public figures who trusted us with their story."
        actions={
          <>
            <SmartLink to={BOOKING_CTA.href} className="btn btn-lg btn-lime">
              {BOOKING_CTA.label}
            </SmartLink>
            <SmartLink
              to="/portfolio"
              className="btn btn-lg btn-ghost text-white"
            >
              See the work
            </SmartLink>
          </>
        }
        overWidth="narrow"
        over={
          featured ? (
            <figure className="frame">
              <div className="cl-feature">
                {featured.photo ? (
                  <ResponsiveImage
                    image={{
                      ...featured.photo,
                      alt: `Portrait of ${featured.author_name}`,
                    }}
                    sizes="(min-width: 768px) 320px, 92vw"
                    className="cl-feature-img"
                  />
                ) : null}
                <div className="grid content-between gap-8 p-[clamp(22px,3vw,44px)]">
                  <blockquote className="sub text-fg">
                    <p>“{featured.quote}”</p>
                  </blockquote>
                  <figcaption className="flex flex-wrap items-end justify-between gap-4">
                    <span className="grid gap-0.5">
                      <span className="font-medium">
                        {featured.author_name}
                      </span>
                      {byline(featured) ? (
                        <span className="text-sm text-fg-2">
                          {byline(featured)}
                        </span>
                      ) : null}
                    </span>
                    {featured.project_slug ? (
                      <Link
                        to={`/portfolio/${featured.project_slug}`}
                        className="btn btn-soft"
                      >
                        See the project
                      </Link>
                    ) : null}
                  </figcaption>
                </div>
              </div>
            </figure>
          ) : null
        }
      />

      {clients.length ? (
        <section className="w mt-(--gap)" aria-labelledby="client-wall-heading">
          <SectionHead
            eyebrow="Who we work with"
            title="People and brands we've made work for"
            id="client-wall-heading"
            aside={
              anyDemo ? (
                <span className="cl-demo">Demo clients</span>
              ) : undefined
            }
          />
          <ul className="cl-wall">
            {clients.map((client) => {
              const work = workFor[client.name];
              if (work) {
                return (
                  <li key={client.name}>
                    <Link
                      to={`/portfolio/${work.slug}`}
                      className="card photo-card cl-tile cl-photo group"
                    >
                      <ResponsiveImage
                        image={{ ...work.cover, alt: "" }}
                        sizes="(min-width: 1024px) 25vw, (min-width: 768px) 33vw, 50vw"
                        className="photo-card-img"
                      />
                      <span className="relative grid gap-1 text-white">
                        <span className="cl-name">{client.name}</span>
                        <span className="text-sm text-white/75">
                          {work.title}
                        </span>
                      </span>
                      {client.sector ? (
                        <span className="eb relative !text-white/80">
                          {client.sector}
                        </span>
                      ) : null}
                    </Link>
                  </li>
                );
              }
              const body = (
                <>
                  {client.logo ? (
                    <ResponsiveImage
                      image={client.logo}
                      sizes="160px"
                      className="h-12 w-auto max-w-[160px] object-contain"
                    />
                  ) : (
                    <span className="cl-name">{client.name}</span>
                  )}
                  {client.sector ? (
                    <span className="eb">{client.sector}</span>
                  ) : null}
                </>
              );
              return (
                <li key={client.name}>
                  {client.website ? (
                    <a
                      href={client.website}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="cl-tile hover:bg-line"
                    >
                      {body}
                    </a>
                  ) : (
                    <div className="cl-tile">{body}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {others.length ? (
        <section className="w mt-(--gap)" aria-labelledby="words-heading">
          <SectionHead
            eyebrow="In their words"
            title="What it was like to work with us"
            id="words-heading"
          />
          <ul className="cl-quotes">
            {others.map((t) => (
              <li key={t.author_name}>
                <QuoteCard t={t} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {!testimonials.length && !clients.length ? (
        <section className="w mt-(--gap) text-center text-fg-2">
          <p>Client stories are on their way.</p>
        </section>
      ) : null}

      <ClosingCta
        title="Your story could be next."
        secondary={{ label: "Watch the showreel", href: "/showreel" }}
      />
    </>
  );
}
