import { Link } from "react-router";

import type { Route } from "./+types/project";
import { ResponsiveImage } from "~/components/media/ResponsiveImage";
import { VideoPlayer } from "~/components/media/VideoPlayer";
import { Blocks } from "~/components/page/Blocks";
import { ClosingCta } from "~/components/page/ClosingCta";
import { PageHero } from "~/components/page/PageHero";
import { ProjectCard, mediumLabel } from "~/components/page/ProjectCard";
import { SectionHead } from "~/components/page/SectionHead";
import { Gallery } from "~/components/work/Gallery";
import { apiGet } from "~/lib/api/client.server";
import { projectDetailSchema } from "~/lib/api/schemas";
import { buildMeta, imageUrl, orgRef, pageUrl } from "~/lib/seo";

export const handle = { navTone: "dark" };

export async function loader({ params }: Route.LoaderArgs) {
  return {
    project: await apiGet(
      `/projects/${encodeURIComponent(params.slug)}/`,
      projectDetailSchema,
    ),
  };
}

export function meta({ loaderData, matches, location }: Route.MetaArgs) {
  const project = loaderData?.project;
  if (!project)
    return buildMeta({ matches, location }, { fallbackTitle: "Project" });
  const client = project.client?.name || project.client_name;
  const fallback =
    project.summary ||
    [
      project.services.map((s) => s.title).join(", "),
      client && `for ${client}`,
      project.location && `in ${project.location}`,
    ]
      .filter(Boolean)
      .join(" ");
  return buildMeta(
    { matches, location },
    {
      seo: project.seo,
      fallbackTitle: project.title,
      fallbackDescription: fallback,
      image: project.cover,
      type: "article",
      crumbs: [
        { name: "Work", path: "/portfolio" },
        { name: project.title, path: `/portfolio/${project.slug}` },
      ],
      schema: [
        {
          "@type": "CreativeWork",
          name: project.title,
          description: project.summary || undefined,
          url: pageUrl(matches, `/portfolio/${project.slug}`),
          image: [project.cover, ...project.gallery]
            .filter(Boolean)
            .slice(0, 6)
            .map((img) => imageUrl(matches, img)),
          creator: orgRef(matches),
          ...(project.year ? { dateCreated: String(project.year) } : {}),
          ...(project.location
            ? { locationCreated: { "@type": "Place", name: project.location } }
            : {}),
          ...(client
            ? { sourceOrganization: { "@type": "Organization", name: client } }
            : {}),
          genre: project.services.map((s) => s.title),
        },
      ],
    },
  );
}

export default function Project({ loaderData }: Route.ComponentProps) {
  const { project } = loaderData;
  const client = project.client?.name ?? project.client_name;
  // With no cover photo the first film opens the page instead.
  const leadVideo = project.cover ? undefined : project.videos[0];
  const moreVideos = project.cover ? project.videos : project.videos.slice(1);
  const facts = [
    client ? { label: "Client", value: client } : null,
    project.year ? { label: "Year", value: String(project.year) } : null,
    project.location ? { label: "Location", value: project.location } : null,
    { label: "Medium", value: mediumLabel(project.medium) },
    project.services.length
      ? {
          label: project.services.length === 1 ? "Service" : "Services",
          value: (
            <span className="grid gap-1">
              {project.services.map((s) => (
                <Link key={s.slug} to={`/services/${s.slug}`}>
                  {s.title}
                </Link>
              ))}
            </span>
          ),
        }
      : null,
  ].filter((f) => f !== null);

  return (
    <>
      <PageHero
        eyebrow={
          project.is_demo
            ? `Demo project · ${mediumLabel(project.medium)}`
            : mediumLabel(project.medium)
        }
        title={project.title}
        sub={project.summary || undefined}
        over={
          project.cover ? (
            <div className="frame">
              <ResponsiveImage
                image={project.cover}
                sizes="(min-width: 1300px) 1220px, 94vw"
                priority
                className="aspect-[16/9] w-full object-cover"
              />
            </div>
          ) : leadVideo ? (
            <div className="frame">
              <VideoPlayer video={leadVideo} priority />
            </div>
          ) : undefined
        }
      />

      <section
        className="w mt-[clamp(48px,6vw,96px)]"
        aria-label="About this project"
      >
        <dl className="work-facts">
          {facts.map((f) => (
            <div key={f.label}>
              <dt className="eb">{f.label}</dt>
              <dd>{f.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      {project.body.length ? (
        <section
          className="w mt-[clamp(56px,7vw,112px)]"
          aria-label="The story"
        >
          <Blocks blocks={project.body} />
        </section>
      ) : null}

      {moreVideos.length ? (
        <section className="w mt-(--gap)" aria-labelledby="films-heading">
          <SectionHead
            eyebrow="Film"
            title={
              moreVideos.length === 1 ? "Watch the film" : "Watch the films"
            }
            id="films-heading"
          />
          <div className="grid gap-[clamp(24px,3vw,40px)]">
            {moreVideos.map((video) => (
              <div key={video.id} className="frame">
                <VideoPlayer video={video} />
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {project.gallery.length ? (
        <section className="w mt-(--gap)" aria-labelledby="gallery-heading">
          <SectionHead
            eyebrow="Gallery"
            title="From the shoot"
            id="gallery-heading"
            aside={`${project.gallery.length === 1 ? "One photograph" : `${project.gallery.length} photographs`}. Select one to see it full size.`}
          />
          <Gallery images={project.gallery} title={project.title} />
        </section>
      ) : null}

      {project.credits.length || project.testimonial ? (
        <section
          className="w mt-(--gap) grid gap-[clamp(32px,5vw,72px)] lg:grid-cols-2"
          aria-labelledby="credits-heading"
        >
          {project.credits.length ? (
            <div className="grid content-start gap-[clamp(14px,1.6vw,22px)]">
              <p className="eb">Credits</p>
              <h2 id="credits-heading" className="h2 max-w-[12ch]">
                The people behind it.
              </h2>
              <dl className="ticks !max-w-none">
                {project.credits.map((c, i) => (
                  <div key={i} className="flex justify-between gap-6">
                    <dt className="text-fg-2">{c.role}</dt>
                    <dd className="text-right font-medium">{c.name}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ) : null}
          {project.testimonial ? (
            <figure className="work-quote">
              <span className="eb !text-d-fg-2">In their words</span>
              <blockquote className="text-[clamp(22px,2.4vw,34px)] font-medium leading-[1.15] tracking-[-0.03em]">
                “{project.testimonial.quote}”
              </blockquote>
              <figcaption className="flex items-center gap-4">
                {project.testimonial.photo ? (
                  <ResponsiveImage
                    image={{ ...project.testimonial.photo, alt: "" }}
                    sizes="56px"
                    className="size-14 rounded-full object-cover"
                  />
                ) : null}
                <span className="grid">
                  <span className="font-medium">
                    {project.testimonial.author_name}
                  </span>
                  <span className="text-sm text-d-fg-2">
                    {[
                      project.testimonial.author_role,
                      project.testimonial.company,
                    ]
                      .filter(Boolean)
                      .join(", ")}
                  </span>
                </span>
              </figcaption>
            </figure>
          ) : null}
        </section>
      ) : null}

      {project.related.length ? (
        <section className="w mt-(--gap)" aria-labelledby="related-heading">
          <SectionHead
            eyebrow="More work"
            title="Keep watching."
            id="related-heading"
            aside={
              <Link to="/portfolio" className="btn btn-soft">
                All projects →
              </Link>
            }
          />
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {project.related.map((p) => (
              <li key={p.slug}>
                <ProjectCard
                  project={p}
                  sizes="(min-width: 1024px) 440px, (min-width: 640px) 50vw, 100vw"
                  tall
                />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <ClosingCta
        title="Planning something like this?"
        secondary={{ label: "See more work", href: "/portfolio" }}
      />
    </>
  );
}
