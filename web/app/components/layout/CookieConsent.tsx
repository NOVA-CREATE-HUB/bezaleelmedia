import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";

import {
  COOKIE_SETTINGS_EVENT,
  saveConsent,
  useConsent,
  type Consent,
} from "~/lib/analytics/consent";

/**
 * The cookie and analytics notice. Shown until the visitor chooses, and again
 * from "Cookie settings" in the footer. Not a modal: the page stays usable
 * behind it. Until a choice is made only the anonymous page count runs.
 */
export function CookieConsent() {
  const consent = useConsent();
  const [reopened, setReopened] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const reopen = () => {
      setReopened(true);
      // Wait for the banner to render before moving focus to it.
      requestAnimationFrame(() => heading.current?.focus());
    };
    window.addEventListener(COOKIE_SETTINGS_EVENT, reopen);
    return () => window.removeEventListener(COOKIE_SETTINGS_EVENT, reopen);
  }, []);

  // `undefined` until the browser has read the cookie, so a returning visitor never sees it flash.
  if (consent === undefined || (consent && !reopened)) return null;

  const choose = (next: Consent) => {
    saveConsent(next);
    setReopened(false);
  };
  const choice = consent;

  return (
    <section className="consent" aria-labelledby="consent-heading">
      <p className="eb consent-eyebrow">Cookies and analytics</p>
      <h2
        id="consent-heading"
        ref={heading}
        tabIndex={-1}
        className="consent-title"
      >
        Help us make the site better?
      </h2>
      <p className="consent-text">
        We count visits anonymously to learn which work people come to see. With
        your OK we also note clicks, scrolling and how far forms get, never what
        you type. No ads and no third-party trackers.{" "}
        <Link to="/privacy" className="consent-link">
          Read our privacy notice
        </Link>
        .
      </p>
      <details className="consent-details">
        <summary>What we collect</summary>
        <ul>
          <li>
            <strong>Always:</strong> the sign-in cookie when you log in, and
            this choice.
          </li>
          <li>
            <strong>Anonymous count:</strong> the page, where the visit came
            from and the country, with a daily visitor id that can&apos;t
            identify you. Off if you choose essential only.
          </li>
          <li>
            <strong>If you accept:</strong> buttons and cards you click, how far
            you scroll, time on a page, video plays, and which form fields were
            filled in (the field name only).
          </li>
          <li>
            Browsers set to Do Not Track or Global Privacy Control are never
            tracked.
          </li>
        </ul>
      </details>
      {choice ? (
        <p className="consent-now" role="status">
          Your current choice:{" "}
          {choice === "all" ? "analytics accepted" : "essential only"}.
        </p>
      ) : null}
      <div className="consent-actions">
        <button
          type="button"
          className="btn btn-lime"
          onClick={() => choose("all")}
        >
          Accept analytics
        </button>
        <button
          type="button"
          className="btn btn-ghost text-white"
          onClick={() => choose("essential")}
        >
          Essential only
        </button>
      </div>
    </section>
  );
}
