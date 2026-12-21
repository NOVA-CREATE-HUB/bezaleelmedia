import type { ReactNode } from "react";
import { Form, NavLink } from "react-router";

/*
 * The top of every portal page, in the dashboard's look: the portal's own
 * tabs (bookings, profile) as pills with sign out, then a small title, one
 * short line under it, and the page's actions on the right.
 */
export function PortalHeader({
  eyebrow,
  title,
  intro,
  children,
  actions,
  back,
}: {
  /** A link back to the page above, shown over the title. */
  back?: ReactNode;
  eyebrow?: string;
  title: ReactNode;
  intro?: ReactNode;
  /** Details under the title, such as a booking's status. */
  children?: ReactNode;
  /** Buttons on the right of the title (the main one in lime). */
  actions?: ReactNode;
}) {
  return (
    <header className="portal-head">
      <nav aria-label="My account" className="portal-tabs">
        <ul>
          <li>
            <NavLink to="/account" end className="pick portal-tab">
              My bookings
            </NavLink>
          </li>
          <li>
            <NavLink to="/account/profile" className="pick portal-tab">
              Profile
            </NavLink>
          </li>
        </ul>
        <Form method="post" action="/logout">
          <button type="submit" className="btn btn-ghost portal-signout">
            Sign out
          </button>
        </Form>
      </nav>
      <div className="dash-head">
        <div>
          {back ? <p>{back}</p> : null}
          {eyebrow ? <p className="eb">{eyebrow}</p> : null}
          <h1 id="portal-heading" className="dash-title portal-title">
            {title}
          </h1>
          {intro ? <p className="dash-head-sub">{intro}</p> : null}
          {children}
        </div>
        {actions ? <div className="dash-actions">{actions}</div> : null}
      </div>
    </header>
  );
}
