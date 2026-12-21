import type { CSSProperties, PointerEvent, ReactNode } from "react";

/*
 * Five tiles hanging on strings above the hero headline, each a small piece
 * of what Bezaleel does: a camera rolling, a booked quote, the monogram, a
 * live stream, the showreel. On arrival they are lowered in slowly, one
 * after another, and swing gently to rest (CSS: drop, settle); pointing at
 * one gives it a soft nudge. Purely decorative, so hidden from screen
 * readers; all of it stops for people who ask for reduced motion.
 *
 * Positions are in hanging units (--u): x from the centre, l string length,
 * s size, a resting angle, t sway duration, w sway width.
 */
type Hang = { x: number; l: number; s: number; a: number; t: number; w: number };

const TILES: { hang: Hang; className?: string; content: ReactNode }[] = [
  {
    hang: { x: -1.5, l: 0.95, s: 1, a: -7, t: 4.6, w: 3 },
    content: (
      <div className="relative grid h-full w-full place-items-center">
        <span className="absolute top-[14%] left-[14%] size-[16%] border-t-2 border-l-2 border-white/70" />
        <span className="absolute top-[14%] right-[14%] size-[16%] border-t-2 border-r-2 border-white/70" />
        <span className="absolute bottom-[14%] left-[14%] size-[16%] border-b-2 border-l-2 border-white/70" />
        <span className="absolute right-[14%] bottom-[14%] size-[16%] border-r-2 border-b-2 border-white/70" />
        <span className="flex flex-col items-center gap-[3cqw]">
          <span className="flex items-center gap-[4cqw] text-[11cqw] font-medium">
            <span className="size-[8cqw] animate-[blink_1.4s_steps(2)_infinite] rounded-full bg-rec" />
            REC
          </span>
          <span className="text-[10cqw] text-white/70">00:14:22</span>
        </span>
      </div>
    ),
  },
  {
    hang: { x: -0.62, l: 1.5, s: 1.05, a: 4, t: 5.4, w: 2.4 },
    className: "!bg-white !text-ink",
    content: (
      <span className="flex flex-col items-center gap-[3cqw] text-center">
        <small className="text-[9cqw] text-fg-2">Quote</small>
        <b className="font-sans text-[15cqw] leading-none font-semibold tracking-tight">GH₵ 12,500</b>
        <em className="rounded-full bg-lime px-[6cqw] py-[2cqw] text-[8.5cqw] not-italic">Booked</em>
      </span>
    ),
  },
  {
    hang: { x: 0.1, l: 0.55, s: 0.82, a: -3, t: 3.8, w: 3.5 },
    className: "!bg-lime !text-ink",
    content: <span className="font-sans text-[52cqw] leading-none font-bold tracking-[-0.08em]">b</span>,
  },
  {
    hang: { x: 0.78, l: 1.3, s: 1.12, a: 6, t: 5, w: 2.6 },
    content: (
      <span className="flex flex-col items-center gap-[4cqw]">
        <span className="rounded-[2cqw] bg-rec px-[5cqw] py-[1.5cqw] text-[9cqw] font-medium">LIVE</span>
        <span className="text-[13cqw] font-medium">2.4k</span>
        <span className="text-[8cqw] text-white/70">watching</span>
      </span>
    ),
  },
  {
    hang: { x: 1.6, l: 0.8, s: 0.95, a: -4, t: 4.2, w: 3.2 },
    content: (
      <span className="flex flex-col items-center gap-[5cqw]">
        <span className="grid size-[34cqw] place-items-center rounded-full bg-white/15">
          <svg viewBox="0 0 20 20" className="ml-[3cqw] size-[14cqw]" aria-hidden="true">
            <path d="M5 3.5v13l11-6.5z" fill="currentColor" />
          </svg>
        </span>
        <span className="text-[9cqw] text-white/80">Reel 1:34</span>
      </span>
    ),
  },
];

/** Swings the tile's string away from the pointer, like brushing past it. */
function nudge(event: PointerEvent<HTMLDivElement>) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const string = event.currentTarget.parentElement;
  if (!string?.animate) return;
  const box = event.currentTarget.getBoundingClientRect();
  const away = event.clientX < box.left + box.width / 2 ? -1 : 1;
  string.animate(
    [0, 6, -3, 1.5, -0.5, 0].map((deg) => ({ rotate: `${deg * away}deg` })),
    { duration: 2200, easing: "ease-in-out", composite: "add" },
  );
}

export function HangingTiles() {
  return (
    <div className="hang" aria-hidden="true">
      {TILES.map(({ hang, className, content }, i) => (
        <div
          key={i}
          className="ch"
          style={
            {
              // Order of arrival, from the centre out, and which way it swings.
              "--n": [3, 1, 0, 2, 4][i] ?? i,
              "--k": i % 2 ? -1 : 1,
              "--x": hang.x,
              "--l": hang.l,
              "--s": hang.s,
              "--a": `${hang.a}deg`,
              "--t": `${hang.t}s`,
              "--w": hang.w,
            } as CSSProperties
          }
        >
          <div className="tile" onPointerEnter={nudge}>
            <div className={`in ${className ?? ""}`}>{content}</div>
          </div>
        </div>
      ))}
    </div>
  );
}
