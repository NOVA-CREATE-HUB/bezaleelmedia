import { useEffect, useRef, useState } from "react";
import { data, Form, Link, redirect, useNavigation } from "react-router";

import type { Route } from "./+types/review";
import { DashboardError } from "~/components/dashboard/DashboardError";
import { homeFor } from "~/lib/auth/roles";
import { requireStaff } from "~/lib/auth/session.server";
import { isContentType, TYPES } from "~/lib/dashboard/content";
import { failure, reviewQueue, send, unreachable } from "~/lib/dashboard/content.server";

/*
 * /dashboard/review: everything Editors have sent for review, across
 * projects, services, pages and testimonials, oldest first. Publishers and
 * Administrators publish or send back from here; Editors are sent to their
 * own overview. Customer reviews arrive here as testimonials.
 */

export async function loader({ request }: Route.LoaderArgs) {
  const staff = await requireStaff(request);
  if (!staff.me.permissions.can_publish) throw redirect(homeFor(staff.me.role), { headers: staff.headers });
  const queue = await reviewQueue(staff);
  return data(queue, { headers: staff.headers });
}

type Result =
  | { ok: true; key: string; message: string }
  | { ok: false; key: string; message: string; checklist: string[] };

export async function action({ request }: Route.ActionArgs) {
  const staff = await requireStaff(request);
  const form = await request.formData();
  const type = String(form.get("type") ?? "");
  const id = Number(form.get("id"));
  const intent = String(form.get("intent") ?? "");
  const key = `${type}-${id}`;
  const name = String(form.get("name") ?? "It").slice(0, 160);
  const reply = (r: Result) => data(r, { headers: staff.headers });
  if (!isContentType(type) || !Number.isInteger(id) || !["publish", "reject"].includes(intent)) {
    return reply({ ok: false, key, message: "That button isn't available here.", checklist: [] });
  }
  const note = String(form.get("note") ?? "").trim().slice(0, 1000);
  const sent = await send(staff, "POST", `/dashboard/${type}/${id}/${intent}/`, intent === "reject" ? { note } : undefined);
  if (!sent) {
    const u = unreachable();
    return reply({ ok: false, key, message: u.message, checklist: [] });
  }
  if (sent.status === 200) {
    return reply({
      ok: true,
      key,
      message: intent === "publish" ? `Published “${name}”. It is live on the website now.` : `Sent “${name}” back as a draft.`,
    });
  }
  const failed = failure(sent, "That didn't work. Please try again.");
  const checklist = failed.ok ? [] : failed.checklist;
  return reply({
    ok: false,
    key,
    message: checklist.length && intent === "publish" ? `“${name}” can't go live yet. Fix these first:` : failed.message,
    checklist,
  });
}

export function meta() {
  return [{ title: "Review queue | Bezaleel Studio" }, { name: "robots", content: "noindex" }];
}

function ReviewItem({
  row,
  result,
  busy,
}: {
  row: Route.ComponentProps["loaderData"]["rows"][number];
  result: Result | undefined;
  busy: boolean;
}) {
  const [sendingBack, setSendingBack] = useState(false);
  const note = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (sendingBack) note.current?.focus();
  }, [sendingBack]);
  const key = `${row.type}-${row.id}`;
  const mine = result && result.key === key && !result.ok ? result : null;
  const headingId = `review-${key}`;

  return (
    <li className="review-item">
      <div className="review-main">
        <span className="content-thumb" aria-hidden="true">
          {row.thumb ? <img src={row.thumb} alt="" loading="lazy" /> : null}
        </span>
        <div className="min-w-0">
          <p className="eb">{row.typeLabel}</p>
          <h3 id={headingId} className="font-medium break-words">
            {row.name}
            {row.fromCustomer ? <span className="dash-demo">From a customer</span> : null}
          </h3>
          <p className="text-sm break-words text-fg-2">{[row.detail, row.updated].filter(Boolean).join(" · ")}</p>
        </div>
      </div>

      {mine ? (
        <div role="alert" className="auth-error">
          <p>{mine.message}</p>
          {mine.checklist.length ? (
            <ul className="content-checklist">
              {mine.checklist.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      <Form method="post" className="review-actions">
        <input type="hidden" name="type" value={row.type} />
        <input type="hidden" name="id" value={row.id} />
        <input type="hidden" name="name" value={row.name} />
        {sendingBack ? (
          <div className="content-confirm w-full">
            <div className="field">
              <label htmlFor={`note-${key}`}>What needs changing?</label>
              <textarea ref={note} id={`note-${key}`} name="note" rows={3} maxLength={1000} className="input textarea" />
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="submit" name="intent" value="reject" className="btn btn-ink" disabled={busy}>
                {`Send back to draft`}
                <span className="sr-only">{` (${row.name})`}</span>
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => setSendingBack(false)}>
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <>
            <Link to={`/dashboard/content/${row.type}/${row.id}`} className="btn btn-ghost">
              Open<span className="sr-only"> {row.name}</span>
            </Link>
            <button type="button" className="btn btn-ghost" onClick={() => setSendingBack(true)} disabled={busy}>
              Send back<span className="sr-only"> {row.name}</span>
            </button>
            <button type="submit" name="intent" value="publish" className="btn btn-lime" disabled={busy}>
              Publish<span className="sr-only"> {row.name}</span>
            </button>
          </>
        )}
      </Form>
    </li>
  );
}

export default function Review({ loaderData, actionData }: Route.ComponentProps) {
  const { rows, failed } = loaderData;
  const navigation = useNavigation();
  const busy = navigation.state !== "idle";
  const done = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (actionData?.ok) done.current?.focus();
  }, [actionData]);

  return (
    <div className="grid gap-[clamp(20px,2.4vw,32px)]">
      <header className="grid justify-items-start gap-3">
        <p className="eb">Publishing</p>
        <h1 className="dash-title">Review queue</h1>
        <p className="sub max-w-[56ch] text-fg-2">
          Work Editors have sent for review, oldest first. Publish it, or send it back with a note saying what to change.
        </p>
      </header>

      {actionData?.ok ? (
        <p ref={done} tabIndex={-1} role="status" className="dash-success">
          {actionData.message}
        </p>
      ) : null}
      {failed.length ? (
        <p className="dash-note">Couldn't load {failed.join(" and ")} just now. Refresh the page to try again.</p>
      ) : null}

      <section className="panel grid gap-2" aria-labelledby="queue">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="queue" className="dash-h2">
            {rows.length === 1 ? "1 item waiting" : `${rows.length} items waiting`}
          </h2>
        </div>
        {rows.length ? (
          <ul className="grid">
            {rows.map((row) => (
              <ReviewItem key={`${row.type}-${row.id}`} row={row} result={actionData} busy={busy} />
            ))}
          </ul>
        ) : (
          <p className="dash-empty">Nothing to review. When an Editor sends work for review, it appears here.</p>
        )}
      </section>

      <p className="text-sm text-fg-2">
        Looking for something else?{" "}
        {(["projects", "services", "pages", "testimonials"] as const).map((t, i, all) => (
          <span key={t}>
            <Link to={`/dashboard/content/${t}?status=in_review`} className="underline underline-offset-4">
              {TYPES[t].plural}
            </Link>
            {i < all.length - 1 ? ", " : ""}
          </span>
        ))}
        .
      </p>
    </div>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return <DashboardError error={error} />;
}
