import type { Cta, MenuItem, Site } from "~/lib/api/schemas";

/*
 * Menus come from the CMS (site settings, menus.main / menus.footer). These
 * are used only when the settings cannot load, so the site stays navigable
 * if the API is down.
 */
const item = (label: string, href: string): MenuItem => ({ label, href, open_in_new_tab: false, children: [] });

export const FALLBACK_NAV: MenuItem[] = [
  item("Work", "/portfolio"),
  item("Showreel", "/showreel"),
  item("Services", "/services"),
  item("About", "/about"),
  item("Clients", "/clients"),
  item("Journal", "/journal"),
  item("Contact", "/contact"),
];

/**
 * Short captions beside each item in the phone and tablet menu. Menu items
 * from the CMS carry no caption yet, so known paths get one here; any other
 * item shows without.
 */
const NAV_CAPTIONS: Record<string, string> = {
  "/portfolio": "Selected work",
  "/showreel": "Watch the reel",
  "/services": "What we make",
  "/about": "The studio",
  "/clients": "Who we work with",
  "/journal": "Notes and news",
  "/contact": "Say hello",
  "/book": "Start a project",
};

export function navCaption(href: string): string | undefined {
  return NAV_CAPTIONS[href.replace(/\/+$/, "") || "/"];
}

/** The booking call to action in the header; the brief's key conversion. */
export const BOOKING_CTA: Cta = { label: "Book a project", href: "/book" };

export function mainNav(site: Site | null | undefined): MenuItem[] {
  return site?.menus.main.length ? site.menus.main : FALLBACK_NAV;
}

export function footerNav(site: Site | null | undefined): MenuItem[] {
  return site?.menus.footer ?? [];
}

/** Links from the CMS may point off-site; those open as normal anchors. */
export function isInternal(href: string): boolean {
  return href.startsWith("/") && !href.startsWith("//");
}
