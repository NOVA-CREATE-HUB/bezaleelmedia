import { useSyncExternalStore } from "react";

/*
 * The visitor's choice about analytics, kept in a first-party cookie so both
 * the browser tracker and our server can read it.
 *
 *  - no choice yet: only the anonymous page count our server keeps (no cookie,
 *    no browser tracking).
 *  - "all": the browser tracker also counts clicks, scrolling, time on page and
 *    form steps (field names only, never what was typed).
 *  - "essential": nothing is recorded at all, not even the page count.
 *
 * Do Not Track and Global Privacy Control always win, whatever the cookie says.
 */

export const CONSENT_COOKIE = "bz_consent";
export type Consent = "all" | "essential";

/** Ask again after about six months. */
const MAX_AGE = 60 * 60 * 24 * 182;
/** Fired on window when the visitor makes or changes their choice. */
export const CONSENT_EVENT = "bz:consent";
/** Fired on window to open the cookie banner again (the footer's "Cookie settings"). */
export const COOKIE_SETTINGS_EVENT = "bz:cookie-settings";

export function parseConsent(
  cookieHeader: string | null | undefined,
): Consent | null {
  const match = /(?:^|;\s*)bz_consent=(all|essential)(?:;|$)/.exec(
    cookieHeader ?? "",
  );
  return match ? (match[1] as Consent) : null;
}

export function readConsent(): Consent | null {
  return typeof document === "undefined" ? null : parseConsent(document.cookie);
}

export function saveConsent(consent: Consent): void {
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${CONSENT_COOKIE}=${consent}; Max-Age=${MAX_AGE}; Path=/; SameSite=Lax${secure}`;
  window.dispatchEvent(
    new CustomEvent<Consent>(CONSENT_EVENT, { detail: consent }),
  );
}

export function openCookieSettings(): void {
  window.dispatchEvent(new Event(COOKIE_SETTINGS_EVENT));
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(CONSENT_EVENT, onChange);
  return () => window.removeEventListener(CONSENT_EVENT, onChange);
}

/**
 * The visitor's current choice, kept in step with the cookie. On the server,
 * and in the browser before hydration, it is `undefined`: unknown, not "no choice".
 */
export function useConsent(): Consent | null | undefined {
  return useSyncExternalStore(subscribe, readConsent, () => undefined);
}
