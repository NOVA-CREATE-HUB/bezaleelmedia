import { useEffect, useRef } from "react";

/** Places we send signal to and from, as [latitude, longitude]. Accra is the hub. */
const ACCRA: [number, number] = [5.6, -0.19];
const ROUTES: [number, number][] = [
  [6.69, -1.62], // Kumasi
  [9.4, -0.84], // Tamale
  [6.52, 3.38], // Lagos
  [5.36, -4.0], // Abidjan
  [51.5, -0.12], // London
  [40.71, -74.0], // New York
  [-26.2, 28.04], // Johannesburg
  [25.2, 55.27], // Dubai
];

type Vec = [number, number, number];

function toVec([lat, lon]: [number, number]): Vec {
  const a = (lat * Math.PI) / 180;
  const b = (lon * Math.PI) / 180;
  return [Math.cos(a) * Math.sin(b), Math.sin(a), Math.cos(a) * Math.cos(b)];
}

/** Point t of the way along the great circle from a to b. */
function slerp(a: Vec, b: Vec, t: number): Vec {
  const dot = Math.min(
    1,
    Math.max(-1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]),
  );
  const omega = Math.acos(dot);
  if (omega < 1e-6) return a;
  const s = Math.sin(omega);
  const k1 = Math.sin((1 - t) * omega) / s;
  const k2 = Math.sin(t * omega) / s;
  return [a[0] * k1 + b[0] * k2, a[1] * k1 + b[1] * k2, a[2] * k1 + b[2] * k2];
}

/**
 * A dotted globe that turns slowly while signals arc out of Accra to the places
 * we stream and deliver to. Drawn on a canvas; decorative, so hidden from
 * assistive tech. Stays still for reduced motion.
 */
export function SignalGlobe({ className }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    // Evenly spread dots on the sphere (Fibonacci lattice).
    const N = 2600;
    const dots: Vec[] = [];
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < N; i++) {
      const y = 1 - (i / (N - 1)) * 2;
      const r = Math.sqrt(1 - y * y);
      dots.push([Math.cos(golden * i) * r, y, Math.sin(golden * i) * r]);
    }
    const hub = toVec(ACCRA);
    const arcs = ROUTES.map((p, i) => ({
      to: toVec(p),
      offset: i / ROUTES.length,
      speed: 0.11 + (i % 3) * 0.025,
    }));

    let w = 0;
    let h = 0;
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      w = rect.width;
      h = rect.height;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);

    const tilt = 0.32;
    const project = (
      v: Vec,
      spin: number,
      R: number,
      cx: number,
      cy: number,
    ) => {
      // Spin about the vertical axis, then tilt towards the viewer.
      const x1 = v[0] * Math.cos(spin) + v[2] * Math.sin(spin);
      const z1 = -v[0] * Math.sin(spin) + v[2] * Math.cos(spin);
      const y2 = v[1] * Math.cos(tilt) - z1 * Math.sin(tilt);
      const z2 = v[1] * Math.sin(tilt) + z1 * Math.cos(tilt);
      return { x: cx + x1 * R, y: cy - y2 * R, z: z2 };
    };

    let frame = 0;
    let visible = true;
    const start = performance.now();
    const draw = (now: number) => {
      const t = reduced ? 0 : (now - start) / 1000;
      const R = Math.min(w, h) * 0.46;
      const cx = w / 2;
      const cy = h / 2;
      // Accra faces us; the globe sways either side so its signals stay in view.
      const spin =
        -Math.atan2(hub[0], hub[2]) - 0.35 + Math.sin(t * 0.18) * 0.45;
      ctx.clearRect(0, 0, w, h);

      // Halo.
      const glow = ctx.createRadialGradient(cx, cy, R * 0.7, cx, cy, R * 1.25);
      glow.addColorStop(0, "rgba(197,244,94,0)");
      glow.addColorStop(0.55, "rgba(197,244,94,0.07)");
      glow.addColorStop(1, "rgba(197,244,94,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);

      for (const d of dots) {
        const p = project(d, spin, R, cx, cy);
        if (p.z < -0.15) continue;
        const a = 0.14 + 0.6 * Math.max(0, p.z);
        ctx.fillStyle = `rgba(214,232,200,${a.toFixed(3)})`;
        ctx.fillRect(p.x, p.y, 1.8, 1.8);
      }

      const hubP = project(hub, spin, R, cx, cy);
      for (const arc of arcs) {
        const steps = 48;
        const pts = [];
        for (let i = 0; i <= steps; i++) {
          const s = i / steps;
          const v = slerp(hub, arc.to, s);
          const lift = 1 + 0.22 * Math.sin(Math.PI * s);
          pts.push(
            project([v[0] * lift, v[1] * lift, v[2] * lift], spin, R, cx, cy),
          );
        }
        // Faint route.
        ctx.beginPath();
        pts.forEach((p, i) =>
          i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y),
        );
        ctx.strokeStyle = "rgba(197,244,94,0.16)";
        ctx.lineWidth = 1;
        ctx.stroke();

        // The signal: a bright head with a fading tail.
        const phase = reduced ? 0.7 : (t * arc.speed + arc.offset) % 1;
        const head = Math.floor(phase * steps * 1.3);
        const tail = 14;
        for (
          let i = Math.max(1, head - tail);
          i <= Math.min(steps, head);
          i++
        ) {
          const a = pts[i - 1];
          const b = pts[i];
          const fade = 1 - (head - i) / tail;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.strokeStyle = `rgba(197,244,94,${(0.9 * fade * (b.z > -0.1 ? 1 : 0.25)).toFixed(3)})`;
          ctx.lineWidth = 1.8;
          ctx.stroke();
        }
        // Landing ping.
        const end = pts[steps];
        if (end.z > -0.1) {
          const ping =
            head >= steps ? 1 - Math.min(1, (head - steps) / (steps * 0.3)) : 0;
          ctx.fillStyle = "rgba(197,244,94,0.85)";
          ctx.beginPath();
          ctx.arc(end.x, end.y, 2.2, 0, Math.PI * 2);
          ctx.fill();
          if (ping > 0) {
            ctx.strokeStyle = `rgba(197,244,94,${(ping * 0.7).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(end.x, end.y, 2 + (1 - ping) * 14, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
      }

      // Accra.
      if (hubP.z > -0.1) {
        const pulse = reduced ? 0 : (t % 2) / 2;
        ctx.fillStyle = "#c5f45e";
        ctx.beginPath();
        ctx.arc(hubP.x, hubP.y, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = `rgba(197,244,94,${(0.8 * (1 - pulse)).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(hubP.x, hubP.y, 4 + pulse * 22, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (!reduced && visible) frame = requestAnimationFrame(draw);
    };

    // Only animate while on screen.
    const io = new IntersectionObserver(([entry]) => {
      const was = visible;
      visible = entry.isIntersecting;
      if (visible && !was && !reduced) frame = requestAnimationFrame(draw);
    });
    io.observe(canvas);
    frame = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      io.disconnect();
    };
  }, []);

  return <canvas ref={ref} className={className} aria-hidden="true" />;
}
