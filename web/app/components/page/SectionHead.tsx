import type { ReactNode } from "react";

/** Label, heading and an optional intro or link on the right. */
export function SectionHead({ eyebrow, title, id, aside }: { eyebrow: string; title: string; id: string; aside?: ReactNode }) {
  return (
    <div className="mb-[clamp(28px,3.4vw,52px)] flex flex-wrap items-end justify-between gap-x-6 gap-y-5">
      <div className="grid gap-[clamp(12px,1.4vw,20px)]">
        <p className="eb">{eyebrow}</p>
        <h2 id={id} className="h2 max-w-[16ch]">
          {title}
        </h2>
      </div>
      {aside ? <div className="max-w-md text-fg-2">{aside}</div> : null}
    </div>
  );
}
