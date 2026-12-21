import { Link } from "react-router";

import { ResponsiveImage } from "~/components/media/ResponsiveImage";
import type { ProjectCard } from "~/lib/api/schemas";

/**
 * The featured project, shown the way a client would meet it: inside a
 * browser window with the phone view in its corner. On large screens the
 * window sits beside the heading and grows to the full width as you scroll
 * (CSS scroll-driven animation in .feat); elsewhere, and with reduced
 * motion, it simply sits full width under the heading.
 *
 * The first featured project from the CMS, with its cover; with no cover the
 * section is left out rather than shown empty.
 */
export function FeaturedShowcase({
  project,
  heading,
  intro,
}: {
  project: ProjectCard | undefined;
  heading: string;
  intro?: string | null;
}) {
  if (!project?.cover) return null;
  const { cover } = project;
  const client = project.client?.name ?? project.client_name;
  const kind = [project.services[0]?.title, project.location, project.year].filter(Boolean).join(" · ");

  return (
    <section className="feat w mt-(--gap)" aria-labelledby="feat-heading">
      <div className="feat-stage">
        <div className="feat-copy grid content-start justify-items-start gap-[clamp(14px,1.6vw,22px)]">
          <p className="eb">Featured work</p>
          <h2 id="feat-heading" className="h2 max-w-[13ch]">
            {heading}
          </h2>
          {intro ? <p className="max-w-[38ch] text-fg-2">{intro}</p> : null}
          <Link to="/portfolio" className="btn btn-lg mt-2 bg-panel hover:bg-line">
            See all work
            <svg viewBox="0 0 20 20" className="size-4" aria-hidden="true">
              <path d="M4 10h11m-4-4 4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </Link>
        </div>

        <div className="feat-frame">
          <p className="feat-bar">
            <svg viewBox="0 0 16 16" className="size-3.5" aria-hidden="true">
              <rect x="3" y="7" width="10" height="7" rx="2" fill="none" stroke="currentColor" strokeWidth="1.3" />
              <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" fill="none" stroke="currentColor" strokeWidth="1.3" />
            </svg>
            <span className="truncate">bezaleel/work/{project.slug}</span>
          </p>

          <Link to="/portfolio" className="feat-screen group">
            <ResponsiveImage image={cover} sizes="(min-width: 1024px) 1400px, 100vw" className="feat-img" />
            <span className="feat-title">
              {client ? <small>{client}</small> : null}
              <strong>{project.title}</strong>
              {kind ? <span className="feat-kind">{kind}</span> : null}
              <span className="feat-cta">View the story</span>
            </span>
            {project.is_demo ? <span className="demo-tag">Demo</span> : null}
          </Link>

          <span className="feat-phone" aria-hidden="true">
            <ResponsiveImage image={cover} sizes="240px" className="feat-img" />
            <span className="feat-phone-title">
              <small>{client}</small>
              {project.title}
            </span>
          </span>
        </div>
      </div>
    </section>
  );
}
