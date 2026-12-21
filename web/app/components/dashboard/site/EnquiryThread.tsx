import { useEffect, useRef, useState } from "react";
import { Form } from "react-router";

import type { FormErrors } from "~/lib/dashboard/site";
import { cedis, fileSize, QUOTE_STATUS_LABEL } from "~/lib/dashboard/site";

import { FormStatus } from "./fields";

/*
 * The conversation around an enquiry: messages with the client (and private
 * notes only staff see, shown on a striped yellow card), quotes and the
 * files the client shared. Each form posts an `intent` to the enquiry
 * page's action.
 */

export type ThreadMessage = {
  id: number;
  body: string;
  from_customer: boolean;
  author_name: string;
  is_internal: boolean;
  when: string;
};

export type ThreadQuote = {
  id: number;
  amount: string;
  currency: string;
  description: string;
  document_url: string;
  valid_until: string;
  validUntil: string;
  status: string;
  is_expired: boolean;
  customer_note: string;
  when: string;
};

export type ThreadFile = { id: number; original_name: string; size: number; note: string; url: string; when: string };

export type ThreadReply = { intent: string; ok: boolean; errors?: FormErrors; at: number };

export function Messages({
  messages,
  clientName,
  hasAccount,
  reply,
  busy,
}: {
  messages: ThreadMessage[] | null;
  clientName: string;
  hasAccount: boolean;
  reply?: ThreadReply;
  busy: boolean;
}) {
  const [internal, setInternal] = useState(!hasAccount);
  const list = useRef<HTMLOListElement>(null);
  const sent = reply?.intent === "message" ? reply : undefined;

  useEffect(() => {
    // Show the newest message after sending.
    if (sent?.ok) list.current?.lastElementChild?.scrollIntoView({ block: "nearest" });
  }, [sent]);

  return (
    <section className="panel grid content-start gap-4" aria-labelledby="conversation">
      <div className="grid gap-1">
        <h2 id="conversation" className="dash-h2">
          Conversation
        </h2>
        <p className="text-sm text-fg-2">
          {hasAccount
            ? `${clientName} sees your messages in their account and gets an email. Private notes stay with the team.`
            : `${clientName} booked without an account, so they can't read messages here. Email or call them, and keep private notes for the team.`}
        </p>
      </div>

      {messages === null ? (
        <p className="dash-note">The conversation couldn't load just now. Refresh the page to try again.</p>
      ) : messages.length ? (
        <ol ref={list} className="thread" aria-label="Messages, oldest first">
          {messages.map((m) => (
            <li key={m.id} className="bubble" data-side={m.from_customer ? "client" : "studio"} data-internal={m.is_internal || undefined}>
              <p className="bubble-meta">
                <span className="font-medium">{m.from_customer ? clientName : m.author_name || "Bezaleel Media"}</span>
                {m.is_internal ? <span className="note-chip">Private note, only staff see it</span> : null}
                <span className="text-fg-2">{m.when}</span>
              </p>
              <p className="message">{m.body}</p>
            </li>
          ))}
        </ol>
      ) : (
        <p className="dash-empty">No messages yet.</p>
      )}

      <FormStatus
        done={Boolean(sent?.ok)}
        errors={sent?.errors}
        stamp={sent?.at}
        doneText={internal ? "Note added for the team." : "Message sent."}
      />
      <Form method="post" className="grid gap-3" key={sent?.ok ? sent.at : "reply"}>
        <input type="hidden" name="intent" value="message" />
        <div className="field">
          <label htmlFor="message-body">{internal ? "Private note for the team" : `Message to ${clientName}`}</label>
          <textarea
            id="message-body"
            name="body"
            rows={4}
            required
            maxLength={4000}
            className="input textarea"
            data-internal={internal || undefined}
            aria-invalid={sent?.errors?.body ? true : undefined}
            aria-describedby={sent?.errors?.body ? "message-error" : undefined}
          />
          {sent?.errors?.body ? (
            <p id="message-error" className="field-error">
              {sent.errors.body}
            </p>
          ) : null}
        </div>
        <label className="site-check">
          <input type="checkbox" name="is_internal" value="true" checked={internal} disabled={!hasAccount} onChange={(e) => setInternal(e.currentTarget.checked)} />
          <span>Private note, only staff see it</span>
        </label>
        {/* A disabled box isn't sent, so say "private" for guests here. */}
        {!hasAccount ? <input type="hidden" name="is_internal" value="true" /> : null}
        <p>
          <button type="submit" className="btn btn-ink" disabled={busy}>
            {busy ? "Sending…" : internal ? "Add the note" : "Send the message"}
          </button>
        </p>
      </Form>
    </section>
  );
}

export function Quotes({
  quotes,
  canSend,
  hasAccount,
  reply,
  busy,
  today,
}: {
  quotes: ThreadQuote[] | null;
  canSend: boolean;
  hasAccount: boolean;
  reply?: ThreadReply;
  busy: string | null;
  today: string;
}) {
  const sent = reply?.intent === "quote" ? reply : undefined;
  const withdrawn = reply?.intent === "withdraw" ? reply : undefined;
  const e = sent?.errors ?? {};

  return (
    <section className="panel grid content-start gap-4" aria-labelledby="quotes">
      <div className="grid gap-1">
        <h2 id="quotes" className="dash-h2">
          Quotes
        </h2>
        <p className="text-sm text-fg-2">
          {hasAccount
            ? "The client accepts or declines in their account. Accepting marks the enquiry as booked."
            : "The client gets the quote by email. They need an account to accept it online."}
        </p>
      </div>

      <FormStatus done={Boolean(withdrawn?.ok)} errors={withdrawn?.errors} stamp={withdrawn?.at} doneText="Quote withdrawn." />

      {quotes === null ? (
        <p className="dash-note">Quotes couldn't load just now. Refresh the page to try again.</p>
      ) : quotes.length ? (
        <ul className="grid gap-3">
          {quotes.map((q) => (
            <li key={q.id} className="quote-card">
              <div className="flex flex-wrap items-baseline justify-between gap-3">
                <p className="quote-amount">{cedis(q.amount, q.currency)}</p>
                <span className="status-chip" data-status={q.status === "accepted" ? "booked" : q.status === "sent" ? "quoted" : "closed"}>
                  {q.status === "sent" && q.is_expired ? "Expired" : (QUOTE_STATUS_LABEL[q.status] ?? q.status)}
                </span>
              </div>
              <p className="message">{q.description}</p>
              <p className="text-sm text-fg-2">
                Sent {q.when} · Valid until {q.validUntil}
                {q.document_url ? (
                  <>
                    {" · "}
                    <a href={q.document_url} target="_blank" rel="noopener" className="underline underline-offset-4">
                      Quote document<span className="sr-only"> (opens in a new tab)</span>
                    </a>
                  </>
                ) : null}
              </p>
              {q.customer_note ? (
                <p className="text-sm">
                  <span className="font-medium">Client's note:</span> {q.customer_note}
                </p>
              ) : null}
              {canSend && q.status === "sent" ? (
                <Form
                  method="post"
                  onSubmit={(ev) => {
                    if (!window.confirm("Withdraw this quote? The client can no longer accept it.")) ev.preventDefault();
                  }}
                >
                  <input type="hidden" name="intent" value="withdraw" />
                  <input type="hidden" name="quote" value={q.id} />
                  <button type="submit" className="btn btn-ghost site-btn-sm site-danger" disabled={busy !== null}>
                    {busy === `withdraw-${q.id}` ? "Withdrawing…" : "Withdraw"}
                  </button>
                </Form>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="dash-empty">No quotes yet.</p>
      )}

      {canSend ? (
        <div className="grid gap-3 border-t border-line pt-4">
          <h3 className="font-medium">Send a quote</h3>
          <FormStatus done={Boolean(sent?.ok)} errors={sent?.errors} stamp={sent?.at} doneText="Quote sent to the client." />
          <Form method="post" className="grid gap-3" key={sent?.ok ? sent.at : "quote"}>
            <input type="hidden" name="intent" value="quote" />
            <div className="site-pair">
              <div className="field">
                <label htmlFor="quote-amount">Amount (GH₵)</label>
                <input
                  id="quote-amount"
                  name="amount"
                  inputMode="decimal"
                  required
                  className="input"
                  aria-invalid={e.amount ? true : undefined}
                  aria-describedby={e.amount ? "quote-amount-error" : undefined}
                />
                {e.amount ? (
                  <p id="quote-amount-error" className="field-error">
                    {e.amount}
                  </p>
                ) : null}
              </div>
              <div className="field">
                <label htmlFor="quote-valid">Valid until</label>
                <input
                  id="quote-valid"
                  name="valid_until"
                  type="date"
                  min={today}
                  required
                  className="input"
                  aria-invalid={e.valid_until ? true : undefined}
                  aria-describedby={e.valid_until ? "quote-valid-error" : undefined}
                />
                {e.valid_until ? (
                  <p id="quote-valid-error" className="field-error">
                    {e.valid_until}
                  </p>
                ) : null}
              </div>
            </div>
            <div className="field">
              <label htmlFor="quote-description">What the quote covers</label>
              <textarea
                id="quote-description"
                name="description"
                rows={4}
                required
                maxLength={4000}
                className="input textarea"
                aria-invalid={e.description ? true : undefined}
                aria-describedby={e.description ? "quote-description-error" : undefined}
              />
              {e.description ? (
                <p id="quote-description-error" className="field-error">
                  {e.description}
                </p>
              ) : null}
            </div>
            <p>
              <button type="submit" className="btn btn-ink" disabled={busy !== null}>
                {busy === "quote-" ? "Sending…" : "Send the quote"}
              </button>
            </p>
          </Form>
        </div>
      ) : (
        <p className="text-sm text-fg-2">Only a Publisher can send quotes.</p>
      )}
    </section>
  );
}

export function SharedFiles({ files }: { files: ThreadFile[] | null }) {
  return (
    <section className="panel grid content-start gap-4" aria-labelledby="shared-files">
      <h2 id="shared-files" className="dash-h2">
        Files from the client
      </h2>
      {files === null ? (
        <p className="dash-note">Files couldn't load just now. Refresh the page to try again.</p>
      ) : files.length ? (
        <ul className="grid">
          {files.map((f) => (
            <li key={f.id} className="work-row">
              <span className="min-w-0">
                <a href={f.url} target="_blank" rel="noopener" className="block font-medium break-all underline underline-offset-4">
                  {f.original_name}
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
                <span className="block text-sm text-fg-2">
                  {fileSize(f.size)} · Shared {f.when}
                  {f.note ? ` · ${f.note}` : ""}
                </span>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="dash-empty">No files yet. Briefs, mood boards and scripts the client shares appear here.</p>
      )}
    </section>
  );
}
