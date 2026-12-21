import { useEffect, useRef, useState, type ReactNode } from "react";
import { Form, Link, NavLink, useLocation } from "react-router";

import { Logo } from "~/components/layout/Logo";
import { homeFor, ROLE_LABELS, type StaffRole } from "~/lib/auth/roles";

import { IconAccount, IconExternal, IconInbox, IconMenu, IconOverview, IconSignOut } from "./icons";

/*
 * The studio dashboard's frame, after the reference dashboard: a quiet
 * sidebar with the studio name, the role badge and icon links (the current
 * page as an outlined pill), and a grey work area for white cards. Below
 * 1024px the sidebar becomes a top bar with a menu.
 *
 * The links shown are the screens that exist. Each new screen (projects,
 * media, enquiries...) adds one line to `links`, with the permission that
 * opens it.
 */

export type ShellViewer = { name: string; email: string; role: StaffRole };

function links(role: ShellViewer["role"]) {
  return [
    { to: homeFor(role), label: "Overview", icon: IconOverview, end: true },
    // Every staff role handles enquiries; exporting is checked on the page.
    { to: "/dashboard/enquiries", label: "Enquiries", icon: IconInbox, end: false },
    { to: "/dashboard/account", label: "Account", icon: IconAccount, end: true },
  ];
}

function NavList({ role }: { role: ShellViewer["role"] }) {
  return (
    <ul className="dash-nav">
      {links(role).map(({ to, label, icon: Icon, end }) => (
        <li key={to}>
          <NavLink to={to} end={end}>
            <Icon />
            <span>{label}</span>
          </NavLink>
        </li>
      ))}
      <li>
        <a href="/" target="_blank" rel="noopener">
          <IconExternal />
          <span>
            View website<span className="sr-only"> (opens in a new tab)</span>
          </span>
        </a>
      </li>
    </ul>
  );
}

function SignOut({ className = "" }: { className?: string }) {
  return (
    <Form method="post" action="/logout" className={className}>
      <button type="submit" className="dash-signout">
        <IconSignOut />
        <span>Sign out</span>
      </button>
    </Form>
  );
}

function Studio({ role }: { role: ShellViewer["role"] }) {
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <span className="truncate font-medium">Studio</span>
      <span className="role-chip" data-role={role}>
        {ROLE_LABELS[role]}
      </span>
    </div>
  );
}

export function DashboardShell({ viewer, children }: { viewer: ShellViewer; children: ReactNode }) {
  const location = useLocation();
  // The menu remembers the page it was opened on, so following a link closes it.
  const [menuOpenOn, setMenuOpenOn] = useState<string | null>(null);
  const menuOpen = menuOpenOn === location.pathname;
  const menuButton = useRef<HTMLButtonElement>(null);
  const menuPanel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenuOpenOn(null);
        menuButton.current?.focus();
      }
    };
    const onPointer = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!menuPanel.current?.contains(target) && !menuButton.current?.contains(target)) setMenuOpenOn(null);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [menuOpen]);

  const home = homeFor(viewer.role);

  return (
    <div className="dash">
      <a
        href="#dash-main"
        className="btn btn-ink sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60]"
      >
        Skip to content
      </a>

      {/* Laptop and up: the sidebar. */}
      <aside className="dash-side" aria-label="Dashboard">
        <Link to={home} className="dash-brand" aria-label="Bezaleel Media Production, dashboard overview">
          <Logo tone="light" className="h-9" />
        </Link>
        <Studio role={viewer.role} />
        <nav aria-label="Dashboard">
          <NavList role={viewer.role} />
        </nav>
        <div className="dash-me">
          <p className="truncate font-medium">{viewer.name || viewer.email}</p>
          <p className="truncate text-sm text-fg-2">{viewer.email}</p>
          <SignOut className="mt-3" />
        </div>
      </aside>

      {/* Phones and tablets: a top bar with a menu. */}
      <header className="dash-bar">
        <Link to={home} className="dash-brand" aria-label="Bezaleel Media Production, dashboard overview">
          <Logo tone="light" className="h-8" />
        </Link>
        <span className="role-chip" data-role={viewer.role}>
          {ROLE_LABELS[viewer.role]}
        </span>
        <button
          ref={menuButton}
          type="button"
          className="dash-menu-button"
          aria-expanded={menuOpen}
          aria-controls="dash-menu"
          onClick={() => setMenuOpenOn(menuOpen ? null : location.pathname)}
        >
          <IconMenu />
          <span>Menu</span>
        </button>
        <div ref={menuPanel} id="dash-menu" className="dash-menu" data-open={menuOpen || undefined} hidden={!menuOpen}>
          <nav aria-label="Dashboard">
            <NavList role={viewer.role} />
          </nav>
          <div className="dash-me">
            <p className="truncate font-medium">{viewer.name || viewer.email}</p>
            <p className="truncate text-sm text-fg-2">{viewer.email}</p>
            <SignOut className="mt-3" />
          </div>
        </div>
      </header>

      <main id="dash-main" tabIndex={-1} className="dash-main focus:outline-none">
        {children}
      </main>
    </div>
  );
}
