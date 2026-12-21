import { Link } from "react-router";

import { describeUsage, type Usage } from "~/lib/dashboard/media";

/** Where a file or video is used, each place linked to its editor when there is one. */
export function UsageList({ usages }: { usages: Usage[] }) {
  return (
    <ul className="grid">
      {usages.map((u) => {
        const d = describeUsage(u);
        const body = (
          <span className="min-w-0">
            <span className="block font-medium break-words">{d.title}</span>
            <span className="block text-sm text-fg-2">
              {d.label}
              {d.where ? `, ${d.where}` : ""}
            </span>
          </span>
        );
        return (
          <li key={`${u.type}-${u.id}-${u.field}`}>
            {d.href ? (
              <Link to={d.href} className="work-row work-link">
                {body}
              </Link>
            ) : (
              <span className="work-row">{body}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
