import {
  useEffect,
  useRef,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from "react";

/*
 * Five tiles hanging on strings above the hero headline, each a small piece
 * of what Bezaleel does, and each one alive: a camera rolling (the timecode
 * runs), a quote that goes from sent to booked, the Bezaleel camera mark,
 * a live stream whose audience climbs, and the showreel playing.
 *
 * On arrival they are lowered in slowly, one after another, and swing gently
 * to rest (CSS: drop, settle). After that they lean toward the pointer, and
 * any tile can be grabbed, pulled on its string and let go to swing back.
 *
 * Purely decorative, so hidden from screen readers; with reduced motion they
 * hang still, showing their finished state.
 *
 * Positions are in hanging units (--u): x from the centre, l string length,
 * s size, a resting angle, t sway duration, w sway width.
 */
type Hang = {
  x: number;
  l: number;
  s: number;
  a: number;
  t: number;
  w: number;
};

const CHECK = (
  <svg viewBox="0 0 20 20" className="size-[1.1em]" aria-hidden="true">
    <path
      d="m5 10.5 3.2 3.2L15 6.8"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
    />
  </svg>
);

/** A photo filling a tile, darkened top and bottom so the labels on it stay readable. */
function TilePhoto({
  name,
  big,
  dim = false,
}: {
  name: string;
  big: number;
  dim?: boolean;
}) {
  return (
    <>
      <img
        src={`/media/hero/${name}-${big}.webp`}
        srcSet={`/media/hero/${name}-240.webp 240w, /media/hero/${name}-${big}.webp ${big}w`}
        sizes="120px"
        width={big}
        height={big}
        alt=""
        draggable={false}
        decoding="async"
        className="absolute inset-0 h-full w-full object-cover"
      />
      <span
        className={`absolute inset-0 bg-[linear-gradient(to_top,rgb(10_17_12/0.85),transparent_45%),linear-gradient(to_bottom,rgb(10_17_12/0.55),transparent_35%)] ${dim ? "bg-black/45" : ""}`}
      />
    </>
  );
}

const TILES: { hang: Hang; className?: string; content: ReactNode }[] = [
  {
    hang: { x: -1.5, l: 0.95, s: 1, a: -7, t: 4.6, w: 3 },
    content: (
      <div className="relative grid h-full w-full place-items-center">
        <TilePhoto name="rec-tile" big={480} />
        <span className="absolute top-[10%] flex items-center gap-[3cqw] rounded-full bg-black/45 px-[6cqw] py-[2cqw] text-[9cqw] font-medium">
          <span className="size-[6.5cqw] animate-[blink_1.4s_steps(2)_infinite] rounded-full bg-rec" />
          REC
        </span>
        <span
          className="absolute bottom-[11%] text-[9.5cqw] text-white/90 tabular-nums"
          data-timecode="862"
        >
          00:14:22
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
        <b className="font-sans text-[15cqw] leading-none font-semibold tracking-tight">
          GH₵ 12,500
        </b>
        <span className="grid text-[8.5cqw]">
          <em className="t-sent col-start-1 row-start-1 rounded-full px-[6cqw] py-[2cqw] not-italic shadow-[inset_0_0_0_1px_#d4d4d4]">
            Sent
          </em>
          <em className="t-booked col-start-1 row-start-1 flex items-center justify-center gap-[2cqw] rounded-full bg-lime px-[5cqw] py-[2cqw] not-italic">
            {CHECK}
            Booked
          </em>
        </span>
      </span>
    ),
  },
  {
    hang: { x: 0.1, l: 0.55, s: 0.82, a: -3, t: 3.8, w: 3.5 },
    className: "!bg-lime !text-ink",
    content: (
      <picture className="t-pop block w-[62%]">
        <source srcSet="/brand/mark-ink.webp" type="image/webp" />
        <img
          src="/brand/mark-ink.png"
          width={264}
          height={320}
          alt=""
          draggable={false}
          className="h-auto w-full"
        />
      </picture>
    ),
  },
  {
    hang: { x: 0.78, l: 1.3, s: 1.12, a: 6, t: 5, w: 2.6 },
    content: (
      <div className="relative grid h-full w-full place-items-center">
        <TilePhoto name="live-tile" big={480} dim />
        <span className="relative flex flex-col items-center gap-[4cqw] pt-[22cqw]">
          <span className="t-live rounded-[2cqw] bg-rec px-[5cqw] py-[1.5cqw] text-[9cqw] font-medium">
            LIVE
          </span>
          <span className="t-count text-[13cqw] font-medium tabular-nums">
            <span>
              <span>2.4k</span>
              <span>2.5k</span>
              <span>2.7k</span>
              <span>2.9k</span>
            </span>
          </span>
          <span className="text-[8cqw] text-white/80">watching</span>
        </span>
      </div>
    ),
  },
  {
    hang: { x: 1.6, l: 0.8, s: 0.95, a: -4, t: 4.2, w: 3.2 },
    content: (
      <div className="relative grid h-full w-full place-items-center">
        <TilePhoto name="reel-tile" big={450} dim />
        <span className="relative flex flex-col items-center gap-[5cqw]">
          <span className="t-play grid size-[34cqw] place-items-center rounded-full bg-black/40 backdrop-blur-[2px]">
            <svg
              viewBox="0 0 20 20"
              className="ml-[3cqw] size-[14cqw]"
              aria-hidden="true"
            >
              <path d="M5 3.5v13l11-6.5z" fill="currentColor" />
            </svg>
          </span>
          <span className="text-[9cqw] text-white/80">Reel 1:34</span>
        </span>
        <span className="t-bar absolute right-[16%] bottom-[13%] left-[16%] h-[3cqw] overflow-hidden rounded-full bg-white/15">
          <i className="block h-full w-full rounded-full bg-lime" />
        </span>
      </div>
    ),
  },
];

const still = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Lean toward the pointer, grab and swing, and the running timecode. */
function useLiveTiles(root: RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const hang = root.current;
    if (!hang || still()) return;
    const cleanups: (() => void)[] = [];

    // The camera keeps rolling.
    const timecode = hang.querySelector<HTMLElement>("[data-timecode]");
    if (timecode) {
      let seconds = Number(timecode.dataset.timecode);
      const pad = (n: number) => String(n).padStart(2, "0");
      const tick = window.setInterval(() => {
        seconds += 1;
        timecode.textContent = `${pad(Math.floor(seconds / 3600))}:${pad(Math.floor(seconds / 60) % 60)}:${pad(seconds % 60)}`;
      }, 1000);
      cleanups.push(() => window.clearInterval(tick));
    }

    // Lean toward the pointer (mouse and pen only; touch has nothing to follow).
    if (window.matchMedia("(pointer: fine)").matches) {
      let frame = 0;
      const onMove = (e: PointerEvent) => {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => {
          const mx = Math.max(
            -1,
            Math.min(1, (e.clientX / window.innerWidth) * 2 - 1),
          );
          hang.style.setProperty("--mx", mx.toFixed(3));
        });
      };
      window.addEventListener("pointermove", onMove, { passive: true });
      cleanups.push(() => {
        cancelAnimationFrame(frame);
        window.removeEventListener("pointermove", onMove);
      });
    }

    // Grab a tile, pull it about on its string, let go and it swings back.
    const onDown = (e: PointerEvent) => {
      const tile = (e.target as Element).closest<HTMLElement>(".tile");
      const arm = tile?.parentElement;
      const string = arm?.parentElement;
      if (!tile || !arm || !string || e.button !== 0) return;
      e.preventDefault();
      tile.setPointerCapture(e.pointerId);

      const pivot = () => arm.getBoundingClientRect();
      const angleAt = (x: number, y: number) => {
        const p = pivot();
        return (-Math.atan2(x - p.left, y - p.top) * 180) / Math.PI;
      };
      const distanceAt = (x: number, y: number) => {
        const p = pivot();
        return Math.hypot(x - p.left, y - p.top);
      };
      const current = Number.parseFloat(getComputedStyle(arm).rotate) || 0;
      const grabOffset = angleAt(e.clientX, e.clientY) - current;
      const grabDistance = distanceAt(e.clientX, e.clientY);
      let angle = current;

      string.classList.add("held");
      arm.getAnimations().forEach((a) => a.cancel());

      const onMove = (m: PointerEvent) => {
        angle = Math.max(
          -65,
          Math.min(65, angleAt(m.clientX, m.clientY) - grabOffset),
        );
        const stretch = Math.max(
          0,
          Math.min(56, distanceAt(m.clientX, m.clientY) - grabDistance),
        );
        arm.style.rotate = `${angle}deg`;
        arm.style.setProperty("--ext", `${stretch}px`);
      };
      const onUp = () => {
        tile.removeEventListener("pointermove", onMove);
        tile.removeEventListener("pointerup", onUp);
        tile.removeEventListener("pointercancel", onUp);
        string.classList.remove("held");
        arm.style.rotate = "";
        arm.style.removeProperty("--ext");
        // Swing back through rest a few times, from where it was let go.
        const rest = Number.parseFloat(getComputedStyle(arm).rotate) || 0;
        const d = angle - rest;
        arm.animate(
          [1, -0.55, 0.3, -0.14, 0.05, 0].map((f) => ({
            rotate: `${d * f}deg`,
          })),
          { duration: 2600, easing: "ease-in-out", composite: "add" },
        );
      };
      tile.addEventListener("pointermove", onMove);
      tile.addEventListener("pointerup", onUp);
      tile.addEventListener("pointercancel", onUp);
    };
    hang.addEventListener("pointerdown", onDown);
    cleanups.push(() => hang.removeEventListener("pointerdown", onDown));

    return () => cleanups.forEach((fn) => fn());
  }, [root]);
}

export function HangingTiles() {
  const root = useRef<HTMLDivElement>(null);
  useLiveTiles(root);

  return (
    <div ref={root} className="hang" aria-hidden="true">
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
          <div className="arm">
            <div className="tile">
              <div className={`in ${className ?? ""}`}>{content}</div>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
