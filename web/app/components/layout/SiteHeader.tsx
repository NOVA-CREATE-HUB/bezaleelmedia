import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation, useMatches } from "react-router";

import { SmartLink } from "~/components/layout/SmartLink";
import type { Site } from "~/lib/api/schemas";
import { homeFor, homeLabel, type Role } from "~/lib/auth/roles";
import { BOOKING_CTA, isInternal, mainNav, navCaption } from "~/lib/nav";

/** A route that opens on a dark hero exports `handle = { navTone: "dark" }`. */
type NavHandle = { navTone?: "dark" | "light" };

/**
 * Floating pill navigation: the wordmark and links on the left; sign-in (or
 * the signed-in person's own area) and the booking button on the right. Over a dark hero it turns light-on-dark, and goes
 * back to dark-on-light once the hero has scrolled away. Below 1024px the
 * links move into a small menu panel under the left pill.
 */
export function SiteHeader({ site, viewer }: { site: Site | null; viewer: { name: string; role: Role } | null }) {
  const nav = mainNav(site);
  const location = useLocation();
  const startsDark = useMatches().some((m) => (m.handle as NavHandle | undefined)?.navTone === "dark");
  const [heroUnderNav, setHeroUnderNav] = useState(true);
  const overDark = startsDark && heroUnderNav;
  // The menu remembers the page it was opened on, so following a link closes it.
  const [menuOpenOn, setMenuOpenOn] = useState<string | null>(null);
  const menuOpen = menuOpenOn === location.pathname;
  const closeMenu = () => setMenuOpenOn(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const menuPanel = useRef<HTMLElement>(null);

  // Light or dark pills, depending on what is under them.
  useEffect(() => {
    if (!startsDark) return;
    const hero = document.querySelector("[data-nav-tone='dark']");
    const update = () => setHeroUnderNav((hero?.getBoundingClientRect().bottom ?? 0) > 68);
    const frame = requestAnimationFrame(update);
    window.addEventListener("scroll", update, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", update);
    };
  }, [startsDark, location.pathname]);

  // Escape or a click outside closes the menu; Escape returns focus to its button.
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        closeMenu();
        menuButton.current?.focus();
      }
    };
    const onPointer = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!menuPanel.current?.contains(target) && !menuButton.current?.contains(target)) closeMenu();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [menuOpen]);

  return (
    <header
      className={`pointer-events-none fixed inset-x-0 top-0 z-50 pt-[calc(var(--nav-top)+env(safe-area-inset-top,0px))] transition-colors duration-300 ${
        overDark ? "nav-dark" : ""
      }`}
    >
      <a
        href="#main"
        className="btn btn-ink pointer-events-auto sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60]"
      >
        Skip to content
      </a>

      <div className="w flex items-start justify-between gap-2.5">
        <div className="pill">
          <Link
            to="/"
            className="flex items-baseline gap-1 py-2 pr-3.5 pl-3 text-[19px] font-bold tracking-[-0.05em]"
            aria-label={`${site?.site_name ?? "Bezaleel Media Production"}, home`}
          >
            bezaleel<span className="inline-block size-1.5 rounded-full bg-lime" aria-hidden="true" />
          </Link>

          <nav aria-label="Main" className="hidden lg:flex">
            {nav.map((item) =>
              isInternal(item.href) && !item.open_in_new_tab ? (
                <NavLink key={item.href} to={item.href} className="pill-link">
                  {item.label}
                </NavLink>
              ) : (
                <SmartLink key={item.href} to={item.href} newTab={item.open_in_new_tab} className="pill-link">
                  {item.label}
                </SmartLink>
              ),
            )}
          </nav>

          <button
            ref={menuButton}
            type="button"
            className="pill-link grid size-10 place-items-center p-0 lg:hidden"
            aria-label="Menu"
            aria-expanded={menuOpen}
            aria-controls="site-menu"
            onClick={() => setMenuOpenOn(menuOpen ? null : location.pathname)}
          >
            <svg
              viewBox="0 0 20 20"
              className={`size-5 transition-transform duration-400 ease-soft ${menuOpen ? "rotate-0" : "rotate-90"}`}
              aria-hidden="true"
            >
              <circle cx="4" cy="10" r="1.6" fill="currentColor" />
              <circle cx="10" cy="10" r="1.6" fill="currentColor" />
              <circle cx="16" cy="10" r="1.6" fill="currentColor" />
            </svg>
          </button>

          <nav
            ref={menuPanel}
            id="site-menu"
            aria-label="Main"
            className="menu lg:hidden"
            data-open={menuOpen ? "" : undefined}
          >
            {nav.map((item) => (
              <SmartLink key={item.href} to={item.href} newTab={item.open_in_new_tab}>
                {item.label}
                {navCaption(item.href) ? <small>{navCaption(item.href)}</small> : null}
              </SmartLink>
            ))}
          </nav>
        </div>

        <div className="pill gap-1">
          {viewer ? (
            <NavLink to={homeFor(viewer.role)} className="pill-link">
              {homeLabel(viewer.role)}
            </NavLink>
          ) : (
            <NavLink to="/login" className="pill-link">
              Log in
            </NavLink>
          )}
          <SmartLink to={BOOKING_CTA.href} className="btn btn-ink" aria-label={BOOKING_CTA.label}>
            <span>
              Book<span className="hidden sm:inline"> a project</span>
            </span>
          </SmartLink>
        </div>
      </div>
    </header>
  );
}
