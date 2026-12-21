import { useEffect, useRef } from "react";
import { data, Form, Link, useNavigation } from "react-router";
import { z } from "zod";

import type { Route } from "./+types/enquiry";
import { DashboardError } from "~/components/dashboard/DashboardError";
import { ApiError } from "~/lib/api/client.server";
import { Messages, Quotes, SharedFiles, type ThreadReply } from "~/components/dashboard/site/EnquiryThread";
import { staffGet, staffSend } from "~/lib/api/staff.server";
import { requireStaff } from "~/lib/auth/session.server";
import { enquirySchema } from "~/lib/dashboard/enquiries.server";
import { loadThread, messageSchema, quoteSchema } from "~/lib/dashboard/enquiry-thread.server";
import { ENQUIRY_STATUS_LABEL, ENQUIRY_STATUSES, kindLabel, statusLabel } from "~/lib/dashboard/enquiry-labels";
import { when } from "~/lib/dashboard/format";
import { amountOrNull } from "~/lib/dashboard/site";
import { save } from "~/lib/dashboard/site.server";

/*
 * /dashboard/enquiries/:id: one enquiry (GET /dashboard/enquiries/{id}/).
 * What the customer sent is read-only; staff set the status, who has it and
 * private notes (PATCH). There is no staff list endpoint yet, so the
 * assignee choice is "me" or "nobody" (or keep whoever has it now).
 *
 * Below that, the conversation (customer portal plan M5C.10): messages with
 * the client and private staff notes, quotes (Publishers send and withdraw
 * them), and the files the client shared. Each form names its `intent`.
 */

const detailSchema = enquirySchema.extend({ has_account: z.boolean().default(false) });

const DATE = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const longDate = (day: string) => {
  const d = new Date(`${day}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? day : DATE.format(d);
};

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
    enquiry = await staffGet(staff, `/dashboard/enquiries/${id}/`, detailSchema);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) throw data("Not found", { status: 404 });
    throw error;
  }
  const preferred = enquiry.preferred_date ? longDate(enquiry.preferred_date) : "";
  const thread = await loadThread(staff, id);
  const now = new Date();
  return data(
    {
      enquiry,
      me: { id: staff.me.id, name: staff.me.name || staff.me.email },
      received: when(enquiry.created_at),
      updated: when(enquiry.updated_at),
      preferred,
      canQuote: staff.me.permissions.can_publish,
      today: now.toISOString().slice(0, 10),
      messages: thread.messages?.map((m) => ({ ...m, when: when(m.created_at, now) })) ?? null,
      quotes:
        thread.quotes?.map((q) => ({ ...q, when: when(q.created_at, now), validUntil: longDate(q.valid_until) })) ?? null,
      files: thread.files?.map((f) => ({ ...f, when: when(f.created_at, now) })) ?? null,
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
  const intent = String(form.get("intent") ?? "save");
  if (intent !== "save") return threadAction(staff, id, intent, form);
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

async function threadAction(staff: Awaited<ReturnType<typeof requireStaff>>, id: number, intent: string, form: FormData) {
  const at = Date.now();
  const reply = (r: Omit<ThreadReply, "intent" | "at">) => data<ThreadReply>({ ...r, intent, at }, { headers: staff.headers });
  if (intent === "message") {
    const body = String(form.get("body") ?? "").trim();
    if (!body) return reply({ ok: false, errors: { body: "Write a message first." } });
    const result = await save(
      staff,
      "POST",
      `/dashboard/enquiries/${id}/messages/`,
      { body, is_internal: form.get("is_internal") === "true" },
      messageSchema,
    );
    return reply(result.ok ? { ok: true } : { ok: false, errors: result.errors });
  }
  if (intent === "quote") {
    const result = await save(
      staff,
      "POST",
      `/dashboard/enquiries/${id}/quotes/`,
      {
        amount: amountOrNull(form.get("amount")),
        currency: "GHS",
        description: String(form.get("description") ?? "").trim(),
        valid_until: String(form.get("valid_until") ?? ""),
      },
      quoteSchema,
    );
    return reply(result.ok ? { ok: true } : { ok: false, errors: result.errors });
  }
  if (intent === "withdraw") {
    const quote = Number(form.get("quote"));
    if (!Number.isInteger(quote) || quote < 1) return reply({ ok: false, errors: { form: "That quote couldn't be found." } });
    const result = await save(staff, "POST", `/dashboard/enquiries/${id}/quotes/${quote}/withdraw/`, undefined, quoteSchema);
    return reply(result.ok ? { ok: true } : { ok: false, errors: result.errors });
  }
  return reply({ ok: false, errors: { form: "That action isn't available. Refresh the page and try again." } });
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

export default function EnquiryPage({ loaderData, actionData: reply }: Route.ComponentProps) {
  const { enquiry: e, me, received, updated, preferred, messages, quotes, files, canQuote, today } = loaderData;
  const navigation = useNavigation();
  const pending = navigation.state === "submitting" ? navigation.formData : undefined;
  const pendingIntent = pending ? String(pending.get("intent") ?? "save") : null;
  const saving = pendingIntent === "save";
  const quoteBusy = pendingIntent === "quote" || pendingIntent === "withdraw" ? `${pendingIntent}-${String(pending?.get("quote") ?? "")}` : null;
  const saved = useRef<HTMLParagraphElement>(null);
  const failed = useRef<HTMLParagraphElement>(null);
  // The handling form's reply has no intent; the conversation's replies do.
  const actionData = reply && !("intent" in reply) ? reply : undefined;
  const threadReply = reply && "intent" in reply ? reply : undefined;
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
            <input type="hidden" name="intent" value="save" />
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

      <div className="dash-grid thread-grid">
        <Messages
          messages={messages}
          clientName={e.name}
          hasAccount={e.has_account}
          reply={threadReply}
          busy={pendingIntent === "message"}
        />
        <div className="grid content-start gap-[clamp(20px,2.4vw,32px)]">
          <Quotes quotes={quotes} canSend={canQuote} hasAccount={e.has_account} reply={threadReply} busy={quoteBusy} today={today} />
          <SharedFiles files={files} />
        </div>
      </div>
    </div>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return <DashboardError error={error} />;
}
