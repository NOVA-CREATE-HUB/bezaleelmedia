import { useEffect, useRef } from "react";
import { data, Form, isRouteErrorResponse, Link, useNavigation } from "react-router";

import type { Route } from "./+types/booking";
import { MessageThread } from "~/components/portal/MessageThread";
import { PortalHeader } from "~/components/portal/PortalHeader";
import { QuoteCard } from "~/components/portal/QuoteCard";
import { Timeline } from "~/components/portal/Timeline";
import { ApiError } from "~/lib/api/client.server";
import { customerGet, customerSend, requireCustomer, type Reply } from "~/lib/auth/customer.server";
import {
  bookingStatus,
  checkFile,
  FILE_ACCEPT,
  FILE_HINT,
  fieldErrors,
  fileSize,
  firstError,
  longDate,
  nextStep,
  stamp,
  TRY_AGAIN,
  UNREACHABLE,
} from "~/lib/portal/format";
import { bookingDetailSchema } from "~/lib/portal/schemas";

/*
 * /account/bookings/:reference: one booking. Where it stands, what the
 * client sent, the conversation with the team, quotes to accept or decline,
 * their reference files, and a review once the work is complete.
 *
 * The API answers 404 for anyone else's booking, and so do we.
 */

function referenceOf(params: Route.LoaderArgs["params"]): string {
  const ref = String(params.reference ?? "").trim();
  if (!/^[A-Za-z0-9-]{3,40}$/.test(ref)) throw data("Not found", { status: 404 });
  return ref;
}

export async function loader({ request, params }: Route.LoaderArgs) {
  const reference = referenceOf(params);
  const customer = await requireCustomer(request);
  try {
    const booking = await customerGet(customer, `/account/bookings/${encodeURIComponent(reference)}/`, bookingDetailSchema);
    return data({ booking }, { headers: customer.headers });
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) throw data("Not found", { status: 404, headers: customer.headers });
    throw error;
  }
}

export type BookingResult =
  | { intent: "message"; ok: true }
  | { intent: "message"; ok: false; error: string }
  | { intent: "quote"; quote: number; ok: boolean; error?: string; decision?: string }
  | { intent: "upload"; ok: boolean; error?: string; name?: string }
  | { intent: "remove"; ok: boolean; error?: string }
  | { intent: "review"; ok: true }
  | { intent: "review"; ok: false; errors: { quote?: string; author_role?: string; company?: string; consent_to_publish?: string; form?: string } };

function problem(reply: Reply, keys: string[] = []): string {
  if (reply.status === 0) return UNREACHABLE;
  if (reply.status === 413) return "That file is too large to send.";
  if (reply.status === 429) return "You're doing that a lot. Please wait a moment and try again.";
  return firstError(reply.body, keys) ?? TRY_AGAIN;
}

export async function action({ request, params }: Route.ActionArgs) {
  const reference = referenceOf(params);
  const customer = await requireCustomer(request);
  const base = `/account/bookings/${encodeURIComponent(reference)}`;
  const form = await request.formData();
  const intent = String(form.get("intent") ?? "");
  const done = (result: BookingResult) => data(result, { headers: customer.headers });

  if (intent === "message") {
    const body = String(form.get("body") ?? "").trim();
    if (!body) return done({ intent, ok: false, error: "Write your message first." });
    const reply = await customerSend(customer, "POST", `${base}/messages/`, { body });
    return done(reply.status === 201 ? { intent, ok: true } : { intent, ok: false, error: problem(reply, ["body"]) });
  }

  if (intent === "quote") {
    const quote = Number(form.get("quote"));
    const decision = String(form.get("decision") ?? "");
    if (!Number.isInteger(quote) || !["accept", "decline"].includes(decision)) {
      return done({ intent, quote, ok: false, error: "Choose Accept or Decline." });
    }
    const note = String(form.get("note") ?? "").trim();
    const reply = await customerSend(customer, "POST", `${base}/quotes/${quote}/respond/`, { decision, note });
    return done(reply.status === 200 ? { intent, quote, ok: true, decision } : { intent, quote, ok: false, error: problem(reply, ["decision", "note"]) });
  }

  if (intent === "upload") {
    const file = form.get("file");
    if (!(file instanceof File) || !file.size) return done({ intent, ok: false, error: "Choose a file to upload." });
    const wrong = checkFile(file);
    if (wrong) return done({ intent, ok: false, error: wrong });
    const upload = new FormData();
    upload.set("file", file, file.name);
    upload.set("note", String(form.get("note") ?? "").trim().slice(0, 300));
    const reply = await customerSend(customer, "POST", `${base}/files/`, upload);
    return done(reply.status === 201 ? { intent, ok: true, name: file.name } : { intent, ok: false, error: problem(reply, ["file", "note"]) });
  }

  if (intent === "remove") {
    const id = Number(form.get("file"));
    if (!Number.isInteger(id)) return done({ intent, ok: false, error: TRY_AGAIN });
    const reply = await customerSend(customer, "DELETE", `${base}/files/${id}/`);
    return done(reply.status === 204 || reply.status === 404 ? { intent, ok: true } : { intent, ok: false, error: problem(reply) });
  }

  if (intent === "review") {
    const review = {
      quote: String(form.get("quote") ?? "").trim(),
      author_role: String(form.get("author_role") ?? "").trim(),
      company: String(form.get("company") ?? "").trim(),
      consent_to_publish: form.get("consent_to_publish") === "on",
    };
    const errors: Extract<BookingResult, { intent: "review"; ok: false }>["errors"] = {};
    if (review.quote.length < 20) errors.quote = "Tell us a little more: at least 20 characters.";
    if (!review.consent_to_publish) errors.consent_to_publish = "Please agree so we can show your review on our site.";
    if (errors.quote || errors.consent_to_publish) return done({ intent, ok: false, errors });
    const reply = await customerSend(customer, "POST", `${base}/review/`, review);
    if (reply.status === 201) return done({ intent, ok: true });
    const keys = ["quote", "author_role", "company", "consent_to_publish"] as const;
    const fields = reply.status === 400 ? fieldErrors(reply.body, keys) : {};
    return done({ intent, ok: false, errors: { ...fields, form: Object.keys(fields).length ? undefined : problem(reply) } });
  }

  throw data("Not found", { status: 404 });
}

export function meta({ loaderData }: Route.MetaArgs) {
  const title = loaderData ? `Booking ${loaderData.booking.reference}` : "Booking";
  return [{ title: `${title} | Bezaleel Media Production` }, { name: "robots", content: "noindex" }];
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="field-row">
      <dt className="text-fg-2">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  );
}

function Files({
  files,
  result,
}: {
  files: Route.ComponentProps["loaderData"]["booking"]["files"];
  result?: BookingResult;
}) {
  const navigation = useNavigation();
  const busy = navigation.state === "submitting" ? String(navigation.formData?.get("intent") ?? "") : "";
  const form = useRef<HTMLFormElement>(null);
  const uploaded = result?.intent === "upload" && result.ok;
  const uploadError = result?.intent === "upload" && !result.ok ? result.error : undefined;
  const removeError = result?.intent === "remove" && !result.ok ? result.error : undefined;

  useEffect(() => {
    if (uploaded) form.current?.reset();
  }, [uploaded, result]);

  return (
    <section className="portal-card grid content-start gap-4" aria-labelledby="files-heading">
      <div className="grid gap-1">
        <h2 id="files-heading" className="portal-h2">
          Your files
        </h2>
        <p className="text-fg-2">Briefs, mood boards, scripts or run sheets. Only you and the Bezaleel team can see them.</p>
      </div>

      {files.length ? (
        <ul className="portal-files">
          {files.map((f) => (
            <li key={f.id}>
              <span className="min-w-0">
                {f.url ? (
                  <a href={f.url} target="_blank" rel="noopener" className="block font-medium break-words underline-offset-4 hover:underline">
                    {f.original_name}
                    <span className="sr-only"> (opens in a new tab)</span>
                  </a>
                ) : (
                  <span className="block font-medium break-words">{f.original_name}</span>
                )}
                <span className="block text-sm text-fg-2">
                  {[fileSize(f.size), stamp(f.created_at), f.note].filter(Boolean).join(" · ")}
                </span>
              </span>
              <Form method="post">
                <input type="hidden" name="intent" value="remove" />
                <input type="hidden" name="file" value={f.id} />
                <button type="submit" className="portal-link-button" disabled={busy === "remove"}>
                  Remove<span className="sr-only"> {f.original_name}</span>
                </button>
              </Form>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-fg-2">No files yet.</p>
      )}
      {removeError ? (
        <p role="alert" className="auth-error">
          {removeError}
        </p>
      ) : null}

      <Form ref={form} method="post" encType="multipart/form-data" className="grid gap-3" noValidate>
        <input type="hidden" name="intent" value="upload" />
        <div className="field">
          <label htmlFor="file">Add a file</label>
          <input
            id="file"
            name="file"
            type="file"
            accept={FILE_ACCEPT}
            className="input portal-file-input"
            aria-describedby={`file-hint${uploadError ? " file-error" : ""}`}
            aria-invalid={uploadError ? true : undefined}
          />
          <p id="file-hint" className="text-sm text-fg-2">
            {FILE_HINT}
          </p>
          {uploadError ? (
            <p id="file-error" className="field-error">
              {uploadError}
            </p>
          ) : null}
        </div>
        <div className="field">
          <label htmlFor="file-note">What is it? (optional)</label>
          <input id="file-note" name="note" maxLength={300} className="input" />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" className="btn btn-ghost" disabled={busy === "upload"}>
            {busy === "upload" ? "Uploading…" : "Upload file"}
          </button>
          {uploaded ? (
            <p role="status" className="text-sm text-fg-2">
              Added {result.name}.
            </p>
          ) : null}
        </div>
      </Form>
    </section>
  );
}

const REVIEW_STATUS: Record<string, string> = {
  in_review: "Thank you! A member of the team is reading it before it goes on the site.",
  published: "Thank you! Your review is on our site.",
  draft: "Thank you! A member of the team is reading it before it goes on the site.",
};

function Review({
  booking,
  result,
}: {
  booking: Route.ComponentProps["loaderData"]["booking"];
  result?: BookingResult;
}) {
  const navigation = useNavigation();
  const sending = navigation.state === "submitting" && navigation.formData?.get("intent") === "review";
  const errors = result?.intent === "review" && !result.ok ? result.errors : {};
  const alert = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (errors.form) alert.current?.focus();
  }, [errors.form]);

  if (booking.review) {
    return (
      <section className="portal-card grid content-start gap-3" aria-labelledby="review-heading">
        <h2 id="review-heading" className="portal-h2">
          Your review
        </h2>
        <blockquote className="portal-pre">“{booking.review.quote}”</blockquote>
        <p role="status" className="text-fg-2">
          {REVIEW_STATUS[booking.review.status] ?? "Thank you for your review."}
        </p>
      </section>
    );
  }
  if (!booking.can_review) return null;

  const describe = (key: keyof typeof errors, extra = "") =>
    [extra, errors[key] ? `${key}-error` : ""].filter(Boolean).join(" ") || undefined;

  return (
    <section className="portal-card grid content-start gap-4" aria-labelledby="review-heading">
      <div className="grid gap-1">
        <h2 id="review-heading" className="portal-h2">
          How did we do?
        </h2>
        <p className="text-fg-2">
          Your words help other people choose us. A member of the team reads every review before it appears on the site.
        </p>
      </div>
      {errors.form ? (
        <p ref={alert} tabIndex={-1} role="alert" className="auth-error">
          {errors.form}
        </p>
      ) : null}
      <Form method="post" className="grid gap-4" noValidate>
        <input type="hidden" name="intent" value="review" />
        <div className="field">
          <label htmlFor="quote">Your review</label>
          <textarea
            id="quote"
            name="quote"
            rows={5}
            minLength={20}
            maxLength={1200}
            required
            className="input textarea"
            aria-invalid={errors.quote ? true : undefined}
            aria-describedby={describe("quote", "quote-hint")}
          />
          <p id="quote-hint" className="text-sm text-fg-2">
            At least 20 characters.
          </p>
          {errors.quote ? (
            <p id="quote-error" className="field-error">
              {errors.quote}
            </p>
          ) : null}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="field">
            <label htmlFor="author_role">Your role (optional)</label>
            <input
              id="author_role"
              name="author_role"
              maxLength={120}
              placeholder="Bride, Marketing lead"
              className="input"
              aria-invalid={errors.author_role ? true : undefined}
              aria-describedby={describe("author_role")}
            />
            {errors.author_role ? (
              <p id="author_role-error" className="field-error">
                {errors.author_role}
              </p>
            ) : null}
          </div>
          <div className="field">
            <label htmlFor="company">Organisation (optional)</label>
            <input
              id="company"
              name="company"
              maxLength={150}
              className="input"
              aria-invalid={errors.company ? true : undefined}
              aria-describedby={describe("company")}
            />
            {errors.company ? (
              <p id="company-error" className="field-error">
                {errors.company}
              </p>
            ) : null}
          </div>
        </div>
        <div className="grid gap-1.5">
          <label className="portal-check">
            <input
              type="checkbox"
              name="consent_to_publish"
              aria-invalid={errors.consent_to_publish ? true : undefined}
              aria-describedby={describe("consent_to_publish")}
            />
            <span>Bezaleel may show this review, with my name, on its website.</span>
          </label>
          {errors.consent_to_publish ? (
            <p id="consent_to_publish-error" className="field-error">
              {errors.consent_to_publish}
            </p>
          ) : null}
        </div>
        <p>
          <button type="submit" className="btn btn-ink" disabled={sending}>
            {sending ? "Sending…" : "Send review"}
          </button>
        </p>
      </Form>
    </section>
  );
}

export default function BookingPage({ loaderData, actionData }: Route.ComponentProps) {
  const { booking } = loaderData;
  const result = actionData;
  const what = booking.service?.title || (booking.kind === "contact" ? "Your message" : "Your booking");
  const date = longDate(booking.preferred_date);
  const quoteResult = result?.intent === "quote" ? result : undefined;
  const answered = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (quoteResult?.ok) answered.current?.focus();
  }, [quoteResult]);

  return (
    <section className="w page-top portal portal-page" aria-labelledby="portal-heading">
      <PortalHeader
        back={
          <Link to="/account" className="back-link">
            ← My bookings
          </Link>
        }
        eyebrow={`Booking ${booking.reference}`}
        title={what}
      >
        <p className="flex flex-wrap items-center gap-3 text-fg-2">
          <span className="status-chip" data-status={booking.status}>
            {bookingStatus(booking.status, booking.status_label)}
          </span>
          <span>Sent {longDate(booking.created_at)}</span>
        </p>
      </PortalHeader>

      <section className="portal-card grid gap-5" aria-labelledby="where-heading">
        <h2 id="where-heading" className="portal-h2">
          Where it stands
        </h2>
        <Timeline steps={booking.timeline} closed={booking.status === "closed"} />
        <p>{nextStep(booking.status)}</p>
        {booking.contact_name ? <p className="text-sm text-fg-2">Your contact at Bezaleel: {booking.contact_name}</p> : null}
      </section>

      {booking.quotes.length ? (
        <section className="portal-card grid content-start gap-4" aria-labelledby="quotes-heading">
          <h2 id="quotes-heading" className="portal-h2">
            {booking.quotes.length === 1 ? "Your quote" : "Your quotes"}
          </h2>
          {quoteResult?.ok ? (
            <p ref={answered} tabIndex={-1} role="status" className="dash-success">
              {quoteResult.decision === "accept"
                ? "Thank you! Your booking is confirmed. We'll be in touch about the next steps."
                : "Thanks for letting us know. Message us if you'd like a different quote."}
            </p>
          ) : null}
          {booking.quotes.map((q) => (
            <QuoteCard key={q.id} quote={q} error={quoteResult && !quoteResult.ok && quoteResult.quote === q.id ? quoteResult.error : undefined} />
          ))}
        </section>
      ) : null}

      <div className="portal-grid">
        <MessageThread
          messages={booking.messages}
          sent={result?.intent === "message" && result.ok}
          error={result?.intent === "message" && !result.ok ? result.error : undefined}
        />

        <section className="portal-card grid content-start gap-4" aria-labelledby="sent-heading">
          <h2 id="sent-heading" className="portal-h2">
            What you sent us
          </h2>
          <dl>
            <Row label="Service">{booking.service?.title || <span className="text-fg-2">Not chosen</span>}</Row>
            <Row label="Date">{date || <span className="text-fg-2">No date yet</span>}</Row>
            <Row label="Location">{booking.location || <span className="text-fg-2">Not given</span>}</Row>
            <Row label="Budget">{booking.budget_label || <span className="text-fg-2">Not given</span>}</Row>
          </dl>
          {booking.description ? (
            <div className="grid gap-2">
              <h3 className="eb">Your message</h3>
              <p className="portal-pre">{booking.description}</p>
            </div>
          ) : null}
        </section>
      </div>

      <div className="portal-grid">
        <Files files={booking.files} result={result} />
        <Review booking={booking} result={result} />
      </div>
    </section>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const missing = isRouteErrorResponse(error) && error.status === 404;
  return (
    <section className="w page-top portal portal-page" aria-labelledby="portal-heading">
      <PortalHeader
        title={missing ? "We couldn't find that booking" : "This page didn't load"}
        intro={
          missing
            ? "It may belong to another account, or the link may be mistyped. Your own bookings are all on your account page."
            : "Something went wrong on our side. Please refresh the page, or try again in a moment."
        }
        actions={
          <Link to="/account" className="btn btn-primary">
            Go to my bookings
          </Link>
        }
      />
    </section>
  );
}
