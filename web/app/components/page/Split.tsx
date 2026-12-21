import type { ReactNode } from "react";

/**
 * A two-column section: label, heading, a short paragraph and a ruled list on
 * one side; a visual in a rounded panel on the other. `flip` puts the visual
 * first on wide screens so long pages alternate. Stacks on phones.
 */
export function Split({
  eyebrow,
  title,
  text,
  points,
  children,
  visual,
  flip = false,
  tone = "panel",
  id,
}: {
  eyebrow: string;
  title: string;
  text?: ReactNode;
  points?: ReactNode[];
  children?: ReactNode;
  visual: ReactNode;
  flip?: boolean;
  tone?: "panel" | "ink" | "bare";
  id?: string;
}) {
  const headingId = id ? `${id}-heading` : undefined;
  return (
    <section id={id} className="w split mt-(--gap)" data-flip={flip ? "" : undefined} aria-labelledby={headingId}>
      <div className="split-copy">
        <p className="eb">{eyebrow}</p>
        <h2 id={headingId} className="h2 max-w-[14ch]">
          {title}
        </h2>
        {text ? <div className="max-w-[44ch] text-fg-2">{text}</div> : null}
        {points?.length ? <Ticks items={points} /> : null}
        {children}
      </div>
      <div className="split-visual" data-tone={tone}>
        {visual}
      </div>
    </section>
  );
}

/** A list ruled by hairlines, as on the reference site. */
export function Ticks({ items }: { items: ReactNode[] }) {
  return (
    <ul className="ticks">
      {items.map((item, i) => (
        <li key={i}>{item}</li>
      ))}
    </ul>
  );
}
