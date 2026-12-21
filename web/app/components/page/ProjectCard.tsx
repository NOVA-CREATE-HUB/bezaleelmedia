import { Link } from "react-router";

import { ResponsiveImage } from "~/components/media/ResponsiveImage";
import type { ProjectCard as Project } from "~/lib/api/schemas";
import { MEDIUMS } from "~/lib/api/schemas";
import { trackCard } from "~/lib/analytics/events";

export const mediumLabel = (value: string) => MEDIUMS.find((m) => m.value === value)?.label ?? value;

/**
 * A project: its photo filling the card, the title and client over a scrim,
 * medium and year as mono labels. Without a cover it falls back to a dark
 * card with the same text, never a broken image.
 */
export function ProjectCard({ project, sizes, tall = false }: { project: Project; sizes: string; tall?: boolean }) {
  const client = project.client?.name ?? project.client_name;
  return (
    <Link
      to={`/portfolio/${project.slug}`}
      {...trackCard("project", project.id)}
      className={`card photo-card pcard group ${tall ? "aspect-[4/5]" : "aspect-[4/3]"}`}
    >
      {project.cover ? <ResponsiveImage image={project.cover} sizes={sizes} className="photo-card-img" /> : null}
      <span className="relative flex items-center justify-between gap-3 p-[clamp(16px,1.8vw,24px)]">
        <span className="pcard-tag">{mediumLabel(project.medium)}</span>
        {project.year ? <span className="eb !text-white/80">{project.year}</span> : null}
      </span>
      <span className="relative mt-auto grid gap-1.5 p-[clamp(16px,1.8vw,24px)] text-white">
        <span className="text-[clamp(19px,1.7vw,24px)] font-medium leading-tight tracking-tight">{project.title}</span>
        <span className="text-sm text-white/75">
          {[client, project.location].filter(Boolean).join(" · ")}
        </span>
      </span>
    </Link>
  );
}
