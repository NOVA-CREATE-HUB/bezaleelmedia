import { Link } from "react-router";

import type { Route } from "./+types/about";
import { ResponsiveImage } from "~/components/media/ResponsiveImage";
import { SmartLink } from "~/components/layout/SmartLink";
import { Blocks } from "~/components/page/Blocks";
import { ClosingCta } from "~/components/page/ClosingCta";
import { PageHero } from "~/components/page/PageHero";
import { Split } from "~/components/page/Split";
import { apiGet } from "~/lib/api/client.server";
import { clientsPageSchema, cmsPageSchema } from "~/lib/api/schemas";
import { BOOKING_CTA } from "~/lib/nav";
import { buildMeta } from "~/lib/seo";

export const handle = { navTone: "dark" };

export async function loader() {
  const [page, clients] = await Promise.all([
    apiGet("/pages/?path=/about/", cmsPageSchema),
    apiGet("/clients/", clientsPageSchema)
      .then((c) => c.clients)
      .catch(() => []),
  ]);
  return { page, clients };
}

export function meta({ loaderData, matches, location }: Route.MetaArgs) {
  const page = loaderData?.page;
  return buildMeta(
    { matches, location },
    {
      seo: page?.seo,
      fallbackTitle: page?.title ?? "About",
      fallbackDescription:
        page?.intro ||
        "The people behind Bezaleel Media Production, how we work, and why craft matters to us.",
      crumbs: [{ name: page?.title ?? "About", path: "/about" }],
    },
  );
}

const CREW = [
  { role: "Director", name: "Producer-led", status: "Booked" },
  { role: "Director of photography", name: "Cinema camera", status: "Booked" },
  { role: "Sound", name: "Boom and lavaliers", status: "Booked" },
  { role: "Photographer", name: "Stills on set", status: "Booked" },
  { role: "Editor and colourist", name: "Accra suite", status: "Next week" },
];

const STEPS = [
  "Your message",
  "Plan and quote",
  "Shoot day",
  "Edit and grade",
  "Delivered",
];

/** Process facts from our own terms, not marketing totals. */
const FACTS = [
  { value: "1", label: "producer with you from first message to delivery" },
  { value: "48h", label: "to the first event gallery" },
  { value: "2", label: "internet lines on every live stream" },
  {
    value: "GH₵",
    label: "quotes in cedis, in writing, before anything is booked",
  },
];

export default function About({ loaderData }: Route.ComponentProps) {
  const { page, clients } = loaderData;
  // The first picture in the story hangs over the hero; the rest reads below.
  const leadIndex = page.body.findIndex((b) => b.type === "image");
  const lead = leadIndex >= 0 ? page.body[leadIndex] : undefined;
  const body = page.body.filter((_, i) => i !== leadIndex);

  return (
    <>
      <PageHero
        eyebrow="About"
        title={page.title}
        sub={page.intro}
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
          lead?.type === "image" ? (
            <figure className="frame">
              <ResponsiveImage
                image={lead.value.image}
                sizes="(min-width: 1240px) 1200px, 92vw"
                priority
                className="aspect-[16/9] w-full object-cover"
              />
            </figure>
          ) : null
        }
      />

      {body.length ? (
        <section className="w mt-(--gap)" aria-label="Our story">
          <Blocks blocks={body} />
        </section>
      ) : null}

      <Split
        id="made-in-accra"
        eyebrow="Made in Accra"
        title="Shot, cut and graded under one roof."
        text={
          <p>
            Our crew and our edit suite are in the same building, so the look
            you approve on set is the look you get at delivery.
          </p>
        }
        points={[
          "Directors, photographers, editors and broadcast engineers",
          "Cinema cameras, drones and a live vision mixer",
          "Work in English, Twi, Ga and Ewe",
          "Across all sixteen regions and West Africa",
        ]}
        tone="ink"
        visual={
          <div className="about-sheet" aria-hidden="true">
            <p className="flex items-center justify-between font-mono text-[12px] text-fg-2">
              <span>Call sheet</span>
              <span>Day 1 of 2</span>
            </p>
            <ul className="grid">
              {CREW.map((c) => (
                <li
                  key={c.role}
                  className="flex items-center justify-between gap-4 border-t border-line py-2.5"
                >
                  <span className="grid">
                    <span className="text-[14px] font-medium">{c.role}</span>
                    <span className="text-[12.5px] text-fg-2">{c.name}</span>
                  </span>
                  <span
                    className={
                      c.status === "Booked"
                        ? "about-pill"
                        : "about-pill about-pill-soft"
                    }
                  >
                    {c.status}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        }
      />

      <Split
        id="one-producer"
        flip
        eyebrow="How we work"
        title="One producer, start to finish."
        text={
          <p>
            You never repeat yourself to a new person halfway through. The
            producer who answers your first message is the one who hands over
            the final files.
          </p>
        }
        points={[
          "A written plan and quote within one working day",
          "A rehearsal before every live stream",
          "Two rounds of changes on every edit",
          "Files in every size you need",
        ]}
        visual={
          <ol className="about-steps" aria-hidden="true">
            {STEPS.map((step, i) => (
              <li key={step} data-done={i < 4 ? "" : undefined}>
                <span className="about-dot">{i < 4 ? "✓" : i + 1}</span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        }
      />

      <section className="w mt-(--gap)" aria-labelledby="facts-heading">
        <h2 id="facts-heading" className="sr-only">
          How we work, in numbers
        </h2>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-10 lg:grid-cols-4">
          {FACTS.map((f) => (
            <div
              key={f.label}
              className="grid content-start gap-3 border-t border-line pt-6"
            >
              <dt className="order-2 text-fg-2">{f.label}</dt>
              <dd className="order-1 text-[clamp(44px,5vw,72px)] font-medium leading-none tracking-[-0.05em]">
                {f.value}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      {clients.length ? (
        <section
          className="w mt-(--gap)"
          aria-labelledby="about-clients-heading"
        >
          <div className="card grid gap-8 p-[clamp(24px,4vw,56px)] lg:grid-cols-[1fr_2fr] lg:items-center">
            <div className="grid gap-4">
              <p className="eb">Who we work with</p>
              <h2 id="about-clients-heading" className="h3 max-w-[14ch]">
                Brands, families, festivals and leaders.
              </h2>
              <Link to="/clients" className="btn btn-ink justify-self-start">
                Clients and testimonials
              </Link>
            </div>
            <ul className="flex flex-wrap gap-2">
              {clients.map((c) => (
                <li
                  key={c.name}
                  className="rounded-full bg-sheet px-4 py-2.5 text-[15px] font-medium tracking-tight"
                >
                  {c.name}
                </li>
              ))}
            </ul>
          </div>
          {clients.some((c) => c.is_demo) ? (
            <p className="eb mt-3">Demo clients for the hackathon build.</p>
          ) : null}
        </section>
      ) : null}

      <ClosingCta />
    </>
  );
}
