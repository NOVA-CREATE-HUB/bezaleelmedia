import { useEffect, useRef } from "react";
import { data, Form, Link, useNavigation } from "react-router";

import type { Route } from "./+types/enquiry";
import { DashboardError } from "~/components/dashboard/DashboardError";
import { ApiError } from "~/lib/api/client.server";
import { staffSend } from "~/lib/api/staff.server";
import { requireStaff } from "~/lib/auth/session.server";
import { enquirySchema, getEnquiry } from "~/lib/dashboard/enquiries.server";
import { ENQUIRY_STATUS_LABEL, ENQUIRY_STATUSES, kindLabel, statusLabel } from "~/lib/dashboard/enquiry-labels";
import { when } from "~/lib/dashboard/format";

/*
 * /dashboard/enquiries/:id: one enquiry (GET /dashboard/enquiries/{id}/).
 * What the customer sent is read-only; staff set the status, who has it and
 * private notes (PATCH). There is no staff list endpoint yet, so the
 * assignee choice is "me" or "nobody" (or keep whoever has it now).
 */

function enquiryId(params: Route.LoaderArgs["params"]): number {
  const id = Number(params.id);
  if (!Number.isInteger(id) || id < 1) throw data("Not found", { status: 404 });
  return id;
}

export async function loader({ request, params }: Route.LoaderArgs) {
  const id = enquiryId(params);
  const staff = await requireStaff(request);
  let enquiry;
  try {
    enquiry = await getEnquiry(staff, id);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) throw data("Not found", { status: 404 });
    throw error;
  }
  const preferred = enquiry.preferred_date
    ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(
        new Date(`${enquiry.preferred_date}T00:00:00Z`),
      )
    : "";
  return data(
    {
      enquiry,
      me: { id: staff.me.id, name: staff.me.name || staff.me.email },
      received: when(enquiry.created_at),
      updated: when(enquiry.updated_at),
      preferred,
    },
    { headers: staff.headers },
  );
}

type Result = { ok: true } | { ok: false; errors: { status?: string; assigned_to?: string; internal_notes?: string; form?: string } };

const first = (value: unknown): string | undefined =>
  Array.isArray(value) && typeof value[0] === "string" ? value[0] : typeof value === "string" ? value : undefined;

export async function action({ request, params }: Route.ActionArgs) {
  const id = enquiryId(params);
  const staff = await requireStaff(request);
  const form = await request.formData();
  const assigned = String(form.get("assigned_to") ?? "");
  const patch = {
    status: String(form.get("status") ?? ""),
    internal_notes: String(form.get("internal_notes") ?? ""),
    assigned_to: assigned ? Number(assigned) : null,
  };

  let reply: { status: number; body: unknown };
  try {
    reply = await staffSend(staff, "PATCH", `/dashboard/enquiries/${id}/`, patch);
  } catch (error) {
    console.error("[enquiry] save unreachable:", error);
    return data<Result>(
      { ok: false, errors: { form: "We couldn't reach the studio server. Your changes weren't saved." } },
      { headers: staff.headers },
    );
  }
  if (reply.status === 200 && enquirySchema.safeParse(reply.body).success) {
    return data<Result>({ ok: true }, { headers: staff.headers });
  }
  const body = (reply.body ?? {}) as Record<string, unknown>;
  const errors = {
    status: first(body.status),
    assigned_to: first(body.assigned_to),
    internal_notes: first(body.internal_notes),
    form:
      reply.status === 403
        ? first(body.detail) ?? "Your role can't change enquiries."
        : first(body.non_field_errors) ?? first(body.detail),
  };
  if (!errors.status && !errors.assigned_to && !errors.internal_notes && !errors.form) {
    errors.form = "Your changes weren't saved. Please try again.";
  }
  return data<Result>({ ok: false, errors }, { headers: staff.headers });
}

export function meta({ loaderData }: Route.MetaArgs) {
  const title = loaderData ? `${loaderData.enquiry.reference} from ${loaderData.enquiry.name}` : "Enquiry";
  return [{ title: `${title} | Bezaleel Studio` }, { name: "robots", content: "noindex" }];
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="field-row">
      <dt className="text-fg-2">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  );
}

export default function EnquiryPage({ loaderData, actionData }: Route.ComponentProps) {
  const { enquiry: e, me, received, updated, preferred } = loaderData;
  const navigation = useNavigation();
  const saving = navigation.state === "submitting";
  const saved = useRef<HTMLParagraphElement>(null);
  const failed = useRef<HTMLParagraphElement>(null);
  const errors = actionData && !actionData.ok ? actionData.errors : {};

  useEffect(() => {
    if (!actionData) return;
    (actionData.ok ? saved : failed).current?.focus();
  }, [actionData]);

  const someoneElse = e.assigned_to !== null && e.assigned_to !== me.id;

  return (
    <div className="grid gap-[clamp(20px,2.4vw,32px)]">
      <p>
        <Link to="/dashboard/enquiries" className="back-link">
          ← All enquiries
        </Link>
      </p>
      <header className="grid justify-items-start gap-3">
        <p className="eb">
          {kindLabel(e.kind)} · {e.reference}
        </p>
        <h1 className="dash-title break-words">{e.name}</h1>
        <p className="flex flex-wrap items-center gap-3 text-fg-2">
          <span className="status-chip" data-status={e.status}>
            {statusLabel(e.status)}
          </span>
          <span>Received {received}</span>
          {e.is_demo ? <span className="dash-demo">Demo</span> : null}
        </p>
      </header>

      <div className="dash-grid">
        <section className="panel grid content-start gap-4" aria-labelledby="what-they-sent">
          <h2 id="what-they-sent" className="dash-h2">
            What they sent
          </h2>
          <dl>
            <Row label="Email">
              <a className="underline underline-offset-4" href={`mailto:${e.email}?subject=${encodeURIComponent(`Your enquiry ${e.reference}`)}`}>
                {e.email}
              </a>
            </Row>
            <Row label="Phone">
              {e.phone ? (
                <a className="underline underline-offset-4" href={`tel:${e.phone.replace(/\s+/g, "")}`}>
                  {e.phone}
                </a>
              ) : (
                <span className="text-fg-2">Not given</span>
              )}
            </Row>
            <Row label="Service">{e.service_title || <span className="text-fg-2">Not chosen</span>}</Row>
            <Row label="Date">{preferred || <span className="text-fg-2">No date yet</span>}</Row>
            <Row label="Location">{e.location || <span className="text-fg-2">Not given</span>}</Row>
            <Row label="Budget">
              {e.budget_label ? (
                <>
                  {e.budget_label}
                  {e.budget_version ? <span className="block text-sm text-fg-2">{e.budget_version}</span> : null}
                </>
              ) : (
                <span className="text-fg-2">Not given</span>
              )}
            </Row>
          </dl>
          <div className="grid gap-2">
            <h3 className="eb">Their message</h3>
            <p className="message">{e.description}</p>
          </div>
          <p className="text-sm text-fg-2">
            {e.consent ? "They agreed to be contacted about this enquiry." : "They did not tick the consent box."}
          </p>
        </section>

        <section className="panel grid content-start gap-4" aria-labelledby="handling">
          <h2 id="handling" className="dash-h2">
            Handling
          </h2>

          {actionData?.ok ? (
            <p ref={saved} tabIndex={-1} role="status" className="dash-success">
              Saved.
            </p>
          ) : null}
          {errors.form ? (
            <p ref={failed} tabIndex={-1} role="alert" className="auth-error">
              {errors.form}
            </p>
          ) : null}

          <Form method="post" className="grid gap-4" key={e.updated_at}>
            <div className="field">
              <label htmlFor="status">Status</label>
              <select
                id="status"
                name="status"
                defaultValue={e.status}
                className="input"
                aria-invalid={errors.status ? true : undefined}
                aria-describedby={errors.status ? "status-error" : undefined}
              >
                {ENQUIRY_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {ENQUIRY_STATUS_LABEL[s]}
                  </option>
                ))}
              </select>
              {errors.status ? (
                <p id="status-error" className="field-error">
                  {errors.status}
                </p>
              ) : null}
            </div>

            <div className="field">
              <label htmlFor="assigned_to">Who has it</label>
              <select
                id="assigned_to"
                name="assigned_to"
                defaultValue={e.assigned_to === null ? "" : String(e.assigned_to)}
                className="input"
                aria-invalid={errors.assigned_to ? true : undefined}
                aria-describedby={errors.assigned_to ? "assigned_to-error" : undefined}
              >
                <option value="">Nobody yet</option>
                {someoneElse ? <option value={String(e.assigned_to)}>{e.assigned_to_name || "Another team member"}</option> : null}
                <option value={String(me.id)}>Me ({me.name})</option>
              </select>
              {errors.assigned_to ? (
                <p id="assigned_to-error" className="field-error">
                  {errors.assigned_to}
                </p>
              ) : null}
            </div>

            <div className="field">
              <label htmlFor="internal_notes">Notes for the team</label>
              <textarea
                id="internal_notes"
                name="internal_notes"
                rows={6}
                defaultValue={e.internal_notes}
                className="input textarea"
                aria-describedby={`notes-hint${errors.internal_notes ? " notes-error" : ""}`}
                aria-invalid={errors.internal_notes ? true : undefined}
              />
              <p id="notes-hint" className="text-sm text-fg-2">
                Only staff see these. The customer never does.
              </p>
              {errors.internal_notes ? (
                <p id="notes-error" className="field-error">
                  {errors.internal_notes}
                </p>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button type="submit" className="btn btn-lg btn-ink" disabled={saving}>
                {saving ? "Saving…" : "Save"}
              </button>
              <span className="text-sm text-fg-2">Last changed {updated}</span>
            </div>
          </Form>
        </section>
      </div>
    </div>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return <DashboardError error={error} />;
}
