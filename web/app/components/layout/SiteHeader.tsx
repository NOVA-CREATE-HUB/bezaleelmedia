import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation } from "react-router";

import { SmartLink } from "~/components/layout/SmartLink";
import type { Site } from "~/lib/api/schemas";
import { BOOKING_CTA, isInternal, mainNav } from "~/lib/nav";

export function SiteHeader({ site }: { site: Site | null }) {
  const nav = mainNav(site);
  const cta = BOOKING_CTA;
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-ink/95 backdrop-blur-sm">
      <a
        href="#main"
        className="label sr-only z-50 bg-bone px-4 py-3 text-ink focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to content
      </a>

      <div className="frame flex h-(--header-height) items-center justify-between gap-6">
        <Link to="/" className="group flex items-baseline gap-3" aria-label={`${site?.site_name ?? "Bezaleel Media Production"}, home`}>
          <span className="font-display text-2xl leading-none tracking-tight">Bezaleel</span>
          <span className="label hidden text-muted sm:inline">Media Production</span>
        </Link>

        <nav aria-label="Main" className="hidden lg:block">
          <ul className="flex items-center gap-7">
            {nav.map((item) => (
              <li key={item.href}>
                {isInternal(item.href) && !item.open_in_new_tab ? (
                  <NavLink
                    to={item.href}
                    className={({ isActive }) =>
                      `label py-2 transition-colors duration-300 ease-out-soft hover:text-bone ${
                        isActive ? "text-bone underline decoration-safelight decoration-2 underline-offset-8" : "text-muted"
                      }`
                    }
                  >
                    {item.label}
                  </NavLink>
                ) : (
                  <SmartLink to={item.href} newTab={item.open_in_new_tab} className="label py-2 text-muted hover:text-bone">
                    {item.label}
                  </SmartLink>
                )}
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex items-center gap-3">
          <SmartLink
            to={cta.href}
            className="label hidden rounded-full bg-bone px-5 py-3 text-ink transition-colors duration-300 ease-out-soft hover:bg-safelight md:inline-block"
          >
            {cta.label}
          </SmartLink>
          <button
            type="button"
            className="label rounded-full border border-line px-5 py-3 lg:hidden"
            aria-haspopup="dialog"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(true)}
          >
            Menu
          </button>
        </div>
      </div>

      <MobileMenu site={site} open={menuOpen} onClose={() => setMenuOpen(false)} />
    </header>
  );
}

function MobileMenu({ site, open, onClose }: { site: Site | null; open: boolean; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const location = useLocation();
  const nav = mainNav(site);
  const cta = BOOKING_CTA;

  // The native modal dialog traps focus and closes on Escape for us.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
    document.documentElement.style.overflow = open ? "hidden" : "";
  }, [open]);

  // Following a link closes the menu.
  useEffect(() => {
    onClose();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only on navigation
  }, [location.pathname]);

  return (
    <dialog
      ref={dialogRef}
      aria-label="Menu"
      onClose={onClose}
      className="m-0 h-dvh max-h-none w-full max-w-none bg-ink text-bone backdrop:bg-ink"
    >
      <div className="frame flex h-full flex-col">
        <div className="flex h-(--header-height) items-center justify-between">
          <span className="font-display text-2xl leading-none">Bezaleel</span>
          <button type="button" className="label rounded-full border border-line px-5 py-3" onClick={onClose}>
            Close
          </button>
        </div>

        <nav aria-label="Main" className="flex-1 overflow-y-auto py-8">
          <ul className="flex flex-col gap-2">
            {nav.map((item, i) => (
              <li key={item.href} className="flex items-baseline gap-4">
                <span className="label w-8 text-muted" aria-hidden="true">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <SmartLink to={item.href} newTab={item.open_in_new_tab} className="font-display text-title hover:text-safelight">
                  {item.label}
                </SmartLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex flex-col gap-4 border-t border-line py-6 sm:flex-row sm:items-center sm:justify-between">
          <SmartLink to={cta.href} className="label rounded-full bg-bone px-5 py-4 text-center text-ink">
            {cta.label}
          </SmartLink>
          {site?.contact.email ? (
            <a href={`mailto:${site.contact.email}`} className="label text-muted hover:text-bone">
              {site.contact.email}
            </a>
          ) : null}
        </div>
      </div>
    </dialog>
  );
}
