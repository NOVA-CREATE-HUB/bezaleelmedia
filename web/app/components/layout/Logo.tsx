/**
 * The Bezaleel Media Production logo. Two versions of the same artwork: cream
 * lettering for dark grounds (the hero) and ink lettering with a deeper lime
 * for light ones. `tone="auto"` shows whichever suits the header's current
 * tone (see .nav-dark); the other is hidden with CSS, so there is no flash.
 */
export function Logo({ tone = "light", className = "" }: { tone?: "light" | "dark" | "auto"; className?: string }) {
  const img = (version: "on-dark" | "on-light", extra = "") => (
    <picture className="contents">
      <source srcSet={`/brand/logo-${version}.webp`} type="image/webp" />
      <img
        src={`/brand/logo-${version}.png`}
        width={426}
        height={144}
        alt=""
        decoding="async"
        className={`h-full w-auto ${extra}`}
      />
    </picture>
  );
  return (
    <span className={`logo inline-flex ${className}`}>
      {tone === "dark" ? img("on-dark") : null}
      {tone === "light" ? img("on-light") : null}
      {tone === "auto" ? (
        <>
          {img("on-dark", "logo-on-dark")}
          {img("on-light", "logo-on-light")}
        </>
      ) : null}
    </span>
  );
}
