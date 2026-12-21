import { useEffect, useRef, useState, type ReactNode } from "react";
import { Form, Link, NavLink, useLocation } from "react-router";

import { Logo } from "~/components/layout/Logo";
import { homeFor, ROLE_LABELS, type StaffRole } from "~/lib/auth/roles";

import {
  IconAccount,
  IconActivity,
  IconAnalytics,
  IconBudget,
  IconClients,
  IconCustomers,
  IconExternal,
  IconHome,
  IconImage,
  IconInbox,
  IconJournal,
  IconMenu,
  IconMenus,
  IconOverview,
  IconPage,
  IconProjects,
  IconQuote,
  IconReview,
  IconServices,
  IconSettings,
  IconSignOut,
  IconStaff,
  IconVideo,
} from "./icons";

/*
 * The studio dashboard's frame, after the reference dashboard: a quiet
 * sidebar with the studio name, the role badge and icon links (the current
 * page as an outlined pill), and a grey work area for white cards. Below
 * 1024px the sidebar becomes a top bar with a menu.
 *
 * The links shown are the screens each role can open (see `groups`).
 */

export type ShellViewer = { name: string; email: string; role: StaffRole };

type NavItem = { to: string; label: string; icon: () => React.JSX.Element; end?: boolean };
type NavGroup = { label: string | null; items: NavItem[] };

/*
 * The screens each role can use, in groups. The server still enforces every
 * rule; this only keeps a role's menu to what it can open. Publishers and
 * Administrators review and edit the site; only Administrators run settings,
 * staff accounts and the activity log.
 */
function groups(role: ShellViewer["role"]): NavGroup[] {
  const publisher = role === "publisher" || role === "administrator";
  const admin = role === "administrator";
  const site: NavItem[] = [
    ...(publisher ? [{ to: "/dashboard/home", label: "Homepage", icon: IconHome }] : []),
    { to: "/dashboard/menus", label: "Menus", icon: IconMenus },
    ...(publisher ? [{ to: "/dashboard/customers", label: "Customers", icon: IconCustomers }] : []),
    ...(admin
      ? [
          { to: "/dashboard/settings", label: "Settings", icon: IconSettings },
          { to: "/dashboard/budget-bands", label: "Budget bands", icon: IconBudget },
          { to: "/dashboard/users", label: "Staff", icon: IconStaff },
          { to: "/dashboard/activity", label: "Activity", icon: IconActivity },
        ]
      : []),
  ];
  return [
    {
      label: null,
      items: [
        { to: homeFor(role), label: "Overview", icon: IconOverview, end: true },
        { to: "/dashboard/enquiries", label: "Enquiries", icon: IconInbox },
        { to: "/dashboard/analytics", label: "Analytics", icon: IconAnalytics },
        ...(publisher ? [{ to: "/dashboard/review", label: "Review queue", icon: IconReview }] : []),
      ],
    },
    {
      label: "Content",
      items: [
        { to: "/dashboard/content/projects", label: "Projects", icon: IconProjects },
        { to: "/dashboard/content/services", label: "Services", icon: IconServices },
        { to: "/dashboard/content/pages", label: "Pages", icon: IconPage },
        { to: "/dashboard/content/posts", label: "Journal", icon: IconJournal },
        { to: "/dashboard/content/testimonials", label: "Testimonials", icon: IconQuote },
        { to: "/dashboard/content/clients", label: "Clients", icon: IconClients },
      ],
    },
    {
      label: "Library",
      items: [
        { to: "/dashboard/media", label: "Media", icon: IconImage },
        { to: "/dashboard/videos", label: "Videos", icon: IconVideo },
      ],
    },
    { label: "Site", items: site },
    { label: null, items: [{ to: "/dashboard/account", label: "Account", icon: IconAccount, end: true }] },
  ];
}

function NavList({ role }: { role: ShellViewer["role"] }) {
  return (
    <div className="dash-nav-groups">
      {groups(role)
        .filter((group) => group.items.length > 0)
        .map((group, i) => (
        <div key={group.label ?? `group-${i}`} className="dash-nav-group">
          {group.label ? <p className="dash-nav-label">{group.label}</p> : null}
          <ul className="dash-nav">
            {group.items.map(({ to, label, icon: Icon, end }) => (
              <li key={to}>
                <NavLink to={to} end={end ?? false}>
                  <Icon />
                  <span>{label}</span>
                </NavLink>
              </li>
            ))}
            {i === 0 ? (
              <li>
                <a href="/" target="_blank" rel="noopener">
                  <IconExternal />
                  <span>
                    View website<span className="sr-only"> (opens in a new tab)</span>
                  </span>
                </a>
              </li>
            ) : null}
          </ul>
        </div>
      ))}
    </div>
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
