import { Link } from "react-router";

import type { Route } from "./+types/services";
import { ResponsiveImage } from "~/components/media/ResponsiveImage";
import { SmartLink } from "~/components/layout/SmartLink";
import { ClosingCta } from "~/components/page/ClosingCta";
import { PageHero } from "~/components/page/PageHero";
import { apiGet } from "~/lib/api/client.server";
import { servicesSchema } from "~/lib/api/schemas";
import { BOOKING_CTA } from "~/lib/nav";
import { trackCard } from "~/lib/analytics/events";
import { buildMeta, pageUrl } from "~/lib/seo";

export const handle = { navTone: "dark" };

export async function loader() {
  return { services: await apiGet("/services/", servicesSchema) };
}

export function meta({ loaderData, matches, location }: Route.MetaArgs) {
  const services = loaderData?.services ?? [];
  return buildMeta(
    { matches, location },
    {
      fallbackTitle: "Services",
      fallbackDescription:
        "Videography, photography, live streaming, documentaries and brand work from Accra: from a single portrait to a nationwide live broadcast.",
      image: services.find((s) => s.cover)?.cover,
      crumbs: [{ name: "Services", path: "/services" }],
      schema: [
        {
          "@type": "ItemList",
          name: "Services",
          itemListElement: services.map((s, i) => ({
            "@type": "ListItem",
            position: i + 1,
            name: s.title,
            url: pageUrl(matches, `/services/${s.slug}`),
          })),
        },
      ],
    },
  );
}

const STEPS = [
  {
    title: "Tell us the story",
    text: "A short form or a call. What it is, who it is for, when and where.",
  },
  {
    title: "Plan and quote",
    text: "Within a working day: a plan, a crew and a quote in cedis, no surprises.",
  },
  {
    title: "We make it",
    text: "Shoot days, live broadcasts and edits, with one producer as your contact.",
  },
  {
    title: "Delivered to keep",
    text: "Graded films and edited photos in every size you need, on a page you keep.",
  },
];

export default function Services({ loaderData }: Route.ComponentProps) {
  const { services } = loaderData;
  const fan = services.filter((s) => s.cover).slice(0, 3);

  return (
    <>
      <PageHero
        eyebrow="Services"
        title="What we make"
        sub="Eight crafts under one roof, from a single portrait to a nationwide live broadcast."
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
        over={
          fan.length ? (
            <ul className="svc-fan" aria-label="A few of our services">
              {fan.map((service, i) => (
                <li
                  key={service.slug}
                  style={
                    { "--k": i - (fan.length - 1) / 2 } as React.CSSProperties
                  }
                >
                  <Link
                    to={`/services/${service.slug}`}
                    className="svc-fan-card group"
                  >
                    <ResponsiveImage
                      image={service.cover!}
                      sizes="(min-width: 1024px) 340px, 40vw"
                      className="aspect-[4/5] w-full rounded-[18px] object-cover"
                    />
                    <span className="svc-fan-label">{service.title}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : null
        }
        overWidth="narrow"
      />

      <section className="w mt-(--gap)" aria-labelledby="all-services-heading">
        <div className="mb-[clamp(28px,3.4vw,52px)] grid gap-[clamp(12px,1.4vw,20px)]">
          <p className="eb">Everything we do</p>
          <h2 id="all-services-heading" className="h2 max-w-[16ch]">
            One studio, every kind of story.
          </h2>
        </div>
        <ol className="svc-list">
          {services.map((service, i) => (
            <li key={service.slug}>
              <Link to={`/services/${service.slug}`} className="svc-row group" {...trackCard("service", service.id, i)}>
                <span className="eb">{String(i + 1).padStart(2, "0")}</span>
                <span className="svc-row-title">{service.title}</span>
                <span className="svc-row-text">{service.summary}</span>
                {service.cover ? (
                  <ResponsiveImage
                    image={{ ...service.cover, alt: "" }}
                    sizes="160px"
                    className="svc-row-img"
                  />
                ) : (
                  <span className="hidden lg:block" />
                )}
                <span className="go bg-panel!" aria-hidden="true">
                  →
                </span>
              </Link>
            </li>
          ))}
        </ol>
      </section>

      <section className="w mt-(--gap)" aria-labelledby="process-heading">
        <div className="mb-[clamp(28px,3.4vw,52px)] grid gap-[clamp(12px,1.4vw,20px)]">
          <p className="eb">How it works</p>
          <h2 id="process-heading" className="h2 max-w-[16ch]">
            From first message to final cut.
          </h2>
        </div>
        <ol className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((step, i) => (
            <li
              key={step.title}
              className="grid content-start gap-3 border-t border-line pt-6"
            >
              <span className="grid size-9 place-items-center rounded-full bg-panel font-mono text-[13px]">
                {i + 1}
              </span>
              <h3 className="text-xl font-medium tracking-tight">
                {step.title}
              </h3>
              <p className="text-fg-2">{step.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <ClosingCta
        secondary={{ label: "Watch the showreel", href: "/showreel" }}
      />
    </>
  );
}
