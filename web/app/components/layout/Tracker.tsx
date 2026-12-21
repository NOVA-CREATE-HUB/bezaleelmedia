import { useEffect, useRef } from "react";
import { useLocation } from "react-router";

import { browserOptedOut, startTracker, type Tracker as Running } from "~/lib/analytics/tracker";

/**
 * Starts the browser tracker once for the public site (root.tsx leaves it
 * out for staff and the dashboard) and tells it about client-side page
 * changes. Renders nothing.
 */
export function Tracker() {
  const { pathname } = useLocation();
  const tracker = useRef<Running | null>(null);
  const first = useRef(pathname);

  useEffect(() => {
    if (browserOptedOut()) return;
    const running = startTracker(first.current);
    tracker.current = running;
    return () => {
      running.stop();
      tracker.current = null;
    };
  }, []);

  useEffect(() => {
    tracker.current?.navigate(pathname);
  }, [pathname]);

  return null;
}
