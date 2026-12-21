import type { ReactNode } from "react";
import { Form, NavLink } from "react-router";

/*
 * The top of every portal page: the portal's own tabs (bookings, profile)
 * with sign out, then an eyebrow, the page's heading and intro.
 */
export function PortalHeader({
  eyebrow,
  title,
  intro,
  children,
}: {
  eyebrow: string;
  title: ReactNode;
  intro?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className="portal-head">
      <nav aria-label="My account" className="portal-tabs">
        <ul>
          <li>
            <NavLink to="/account" end>
              My bookings
            </NavLink>
          </li>
          <li>
            <NavLink to="/account/profile">Profile</NavLink>
          </li>
        </ul>
        <Form method="post" action="/logout">
          <button type="submit" className="portal-signout">
            Sign out
          </button>
        </Form>
      </nav>
      <div className="grid justify-items-start gap-[clamp(12px,1.4vw,20px)]">
        <p className="eb">{eyebrow}</p>
        <h1 id="portal-heading" className="portal-title">
          {title}
        </h1>
        {intro ? <p className="sub max-w-[46ch] text-fg-2">{intro}</p> : null}
        {children}
      </div>
    </header>
  );
}
