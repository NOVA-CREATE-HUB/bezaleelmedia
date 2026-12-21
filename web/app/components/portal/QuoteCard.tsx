import { Form, useNavigation } from "react-router";

import { longDate, money } from "~/lib/portal/format";
import type { Quote } from "~/lib/portal/schemas";

const ANSWERED: Record<string, string> = {
  accepted: "You accepted this quote.",
  declined: "You declined this quote.",
};

/** One quote: the amount, what it covers, and Accept or Decline while it is open. */
export function QuoteCard({ quote, error }: { quote: Quote; error?: string }) {
  const navigation = useNavigation();
  const busy =
    navigation.state === "submitting" &&
    navigation.formData?.get("intent") === "quote" &&
    navigation.formData.get("quote") === String(quote.id);
  const open = quote.status === "sent" && !quote.is_expired;
  const until = longDate(quote.valid_until);
  const headingId = `quote-${quote.id}`;
  const chip = quote.status === "accepted" ? "booked" : quote.status === "sent" && !quote.is_expired ? "quoted" : undefined;

  return (
    <article className="portal-quote" aria-labelledby={headingId}>
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h3 id={headingId} className="portal-amount">
          {money(quote.amount, quote.currency)}
        </h3>
        <span className="status-chip" data-status={chip}>
          {quote.is_expired && quote.status === "sent" ? "Expired" : quote.status_label || quote.status}
        </span>
      </div>
      {quote.description ? <p className="portal-pre">{quote.description}</p> : null}
      {until || quote.document_url ? (
        <p className="text-sm text-fg-2">
          {until ? (quote.is_expired ? `This quote ended on ${until}.` : `Valid until ${until}.`) : null}
          {quote.document_url ? (
            <>
              {" "}
              <a href={quote.document_url} className="font-medium text-fg underline underline-offset-4" target="_blank" rel="noopener">
                Open the full quote<span className="sr-only"> (opens in a new tab)</span>
              </a>
            </>
          ) : null}
        </p>
      ) : null}

      {ANSWERED[quote.status] ? (
        <p className="text-sm font-medium">
          {ANSWERED[quote.status]}
          {quote.customer_note ? <span className="block font-normal text-fg-2">Your note: {quote.customer_note}</span> : null}
        </p>
      ) : null}

      {open ? (
        <Form method="post" className="grid gap-3" noValidate>
          <input type="hidden" name="intent" value="quote" />
          <input type="hidden" name="quote" value={quote.id} />
          <div className="field">
            <label htmlFor={`note-${quote.id}`}>A note for the team (optional)</label>
            <textarea id={`note-${quote.id}`} name="note" rows={2} maxLength={1000} className="input textarea" />
          </div>
          {error ? (
            <p role="alert" className="auth-error">
              {error}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-3">
            <button type="submit" name="decision" value="accept" className="btn btn-primary" disabled={busy}>
              Accept quote
            </button>
            <button type="submit" name="decision" value="decline" className="btn btn-ghost" disabled={busy}>
              Decline
            </button>
          </div>
          <p className="text-sm text-fg-2">Accepting confirms your booking with Bezaleel.</p>
        </Form>
      ) : quote.status === "sent" ? (
        <p className="text-sm text-fg-2">Message us below and we'll send you an updated quote.</p>
      ) : null}
    </article>
  );
}
