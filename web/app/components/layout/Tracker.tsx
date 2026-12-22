import { useEffect, useRef } from "react";
import { useLocation } from "react-router";

import { useConsent } from "~/lib/analytics/consent";
import {
  browserOptedOut,
  startTracker,
  type Tracker as Running,
} from "~/lib/analytics/tracker";

/**
 * Starts the browser tracker for the public site (root.tsx leaves it out for
 * staff and the dashboard) once the visitor has accepted analytics on the
 * cookie banner, stops it if they change their mind, and tells it about
 * client-side page changes. Renders nothing.
 */
export function Tracker() {
  const { pathname } = useLocation();
  const tracker = useRef<Running | null>(null);
  const current = useRef(pathname);
  const consent = useConsent();

  useEffect(() => {
    current.current = pathname;
  }, [pathname]);

  useEffect(() => {
    if (consent !== "all" || browserOptedOut()) return;
    // The page the visitor is on was already counted by our server.
    const running = startTracker(current.current);
    tracker.current = running;
    return () => {
      running.stop();
      tracker.current = null;
    };
  }, [consent]);

  useEffect(() => {
    tracker.current?.navigate(pathname);
  }, [pathname]);

  return null;
}
