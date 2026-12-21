import { Fragment, type CSSProperties, type ReactNode } from "react";

/**
 * The dark opening of every inner page, as on the reference site: a mono
 * label, a big headline rising in word by word, a line of copy, up to two
 * buttons, and optionally something (a framed photo, a player, cards) that
 * hangs over the hero's rounded bottom edge into the white sheet.
 *
 * Routes that use it export `handle = { navTone: "dark" }`.
 */
export function PageHero({
  eyebrow,
  title,
  sub,
  actions,
  over,
  overWidth = "wide",
  id = "page-heading",
}: {
  eyebrow: string;
  title: string;
  sub?: ReactNode;
  actions?: ReactNode;
  /** Hangs over the bottom edge; omit for a plain hero. */
  over?: ReactNode;
  overWidth?: "wide" | "narrow";
  id?: string;
}) {
  const words = title.split(/\s+/);
  return (
    <>
      <section className="phero" data-nav-tone="dark" data-over={over ? "" : undefined} aria-labelledby={id}>
        <div className="w relative grid justify-items-center">
          <p className="eb !text-d-fg-2">{eyebrow}</p>
          <h1 id={id} className="phero-title rise">
            {words.map((word, i) => (
              <Fragment key={i}>
                <span style={{ "--i": i } as CSSProperties}>{word}</span>
                {i < words.length - 1 ? " " : null}
              </Fragment>
            ))}
          </h1>
          {sub ? <p className="sub mt-[clamp(16px,1.8vw,24px)] max-w-[44ch]">{sub}</p> : null}
          {actions ? <div className="mt-[clamp(24px,2.6vw,36px)] flex flex-wrap justify-center gap-3">{actions}</div> : null}
        </div>
      </section>
      {over ? (
        <div className="w phero-over" data-width={overWidth}>
          {over}
        </div>
      ) : null}
    </>
  );
}
