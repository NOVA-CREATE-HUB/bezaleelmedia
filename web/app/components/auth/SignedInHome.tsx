import { Form } from "react-router";

import { SmartLink } from "~/components/layout/SmartLink";
import { ROLE_CAN, ROLE_LABELS } from "~/lib/auth/roles";
import type { Viewer } from "~/lib/auth/session.server";

/**
 * Where a signed-in person lands until their full area is built: who they
 * are, the role on their account and what it lets them do, and a way out.
 * The dashboard and portal screens replace the body once the Figma and the
 * backend endpoints for them land.
 */
export function SignedInHome({ viewer, eyebrow, intro }: { viewer: Viewer; eyebrow: string; intro: string }) {
  const firstName = viewer.name.split(" ")[0] || viewer.email;

  return (
    <section className="w page-top grid gap-[clamp(32px,4vw,56px)]" aria-labelledby="area-heading">
      <div className="grid justify-items-start gap-[clamp(14px,1.6vw,22px)]">
        <p className="eb">{eyebrow}</p>
        <h1 id="area-heading" className="h1">
          Hello, {firstName}.
        </h1>
        <p className="sub max-w-[44ch] text-fg-2">{intro}</p>
      </div>

      <div className="grid gap-3 lg:grid-cols-[1fr_1.6fr]">
        <div className="card grid content-between gap-8 p-[clamp(20px,2.4vw,32px)]">
          <dl className="grid gap-4">
            <div className="grid gap-1">
              <dt className="eb">Signed in as</dt>
              <dd className="font-medium break-all">{viewer.email}</dd>
            </div>
            <div className="grid justify-items-start gap-1.5">
              <dt className="eb">Role</dt>
              <dd className="role-chip" data-role={viewer.role}>
                {ROLE_LABELS[viewer.role]}
              </dd>
            </div>
          </dl>
          <Form method="post" action="/logout">
            <button type="submit" className="btn btn-ghost">
              Sign out
            </button>
          </Form>
        </div>

        <div className="card grid content-start gap-5 p-[clamp(20px,2.4vw,32px)]">
          <h2 className="h3">What you can do here</h2>
          <ul className="grid gap-3">
            {ROLE_CAN[viewer.role].map((line) => (
              <li key={line} className="flex gap-3">
                <span className="mt-[0.55em] size-1.5 shrink-0 rounded-full bg-fg" aria-hidden="true" />
                <span>{line}</span>
              </li>
            ))}
          </ul>
          {viewer.role === "customer" ? (
            <p className="mt-2">
              <SmartLink to="/book" className="btn btn-ink">
                Book a project
              </SmartLink>
            </p>
          ) : null}
        </div>
      </div>
    </section>
  );
}
