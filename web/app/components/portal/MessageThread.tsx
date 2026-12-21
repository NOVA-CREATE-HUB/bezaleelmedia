import { useEffect, useRef } from "react";
import { Form, useNavigation } from "react-router";

import { stamp } from "~/lib/portal/format";
import type { Message } from "~/lib/portal/schemas";

/** The conversation with the Bezaleel team about one booking, with a reply box. */
export function MessageThread({ messages, error, sent }: { messages: Message[]; error?: string; sent: boolean }) {
  const navigation = useNavigation();
  const sending = navigation.state === "submitting" && navigation.formData?.get("intent") === "message";
  const form = useRef<HTMLFormElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);

  // A sent message clears the box; a failed one keeps the words and focuses them.
  useEffect(() => {
    if (sent) form.current?.reset();
    if (error) box.current?.focus();
  }, [sent, error]);

  return (
    <section className="portal-card grid content-start gap-4" aria-labelledby="messages-heading">
      <h2 id="messages-heading" className="portal-h2">
        Messages
      </h2>
      {messages.length ? (
        <ol className="portal-thread">
          {messages.map((m) => (
            <li key={m.id} className="portal-bubble" data-from={m.from_customer ? "you" : "team"}>
              <p className="portal-bubble-meta">
                <span className="font-medium">{m.from_customer ? "You" : m.author_name || "Bezaleel Media"}</span>
                <span className="portal-bubble-time">{stamp(m.created_at)}</span>
              </p>
              <p className="portal-pre">{m.body}</p>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-fg-2">No messages yet. Ask us anything about your project and the team will reply here.</p>
      )}

      <Form ref={form} method="post" className="grid gap-3" noValidate>
        <input type="hidden" name="intent" value="message" />
        <div className="field">
          <label htmlFor="message-body">Write to the team</label>
          <textarea
            ref={box}
            id="message-body"
            name="body"
            rows={4}
            maxLength={5000}
            required
            className="input textarea"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "message-error" : undefined}
          />
          {error ? (
            <p id="message-error" className="field-error">
              {error}
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" className="btn btn-ink" disabled={sending}>
            {sending ? "Sending…" : "Send message"}
          </button>
          {sent ? (
            <p role="status" className="text-sm text-fg-2">
              Sent. We'll reply here and by email.
            </p>
          ) : null}
        </div>
      </Form>
    </section>
  );
}
