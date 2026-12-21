import { useEffect, useRef, useState } from "react";
import { data, Form, redirect, useNavigation } from "react-router";

import type { Route } from "./+types/profile";
import { PortalHeader } from "~/components/portal/PortalHeader";
import { customerMeSchema, customerSend, endCustomerSession, requireCustomer } from "~/lib/auth/customer.server";
import { fieldErrors, firstError, TRY_AGAIN, UNREACHABLE } from "~/lib/portal/format";

/*
 * /account/profile: the client's details (name, phone, organisation, news
 * by email), their password, and deleting the account. Deleting keeps the
 * booking records Bezaleel needs but removes the client's personal details
 * (M5C.9), and signs them out.
 */

export async function loader({ request }: Route.LoaderArgs) {
  const customer = await requireCustomer(request);
  return data({ me: customer.me }, { headers: customer.headers });
}

const DETAIL_KEYS = ["name", "phone", "organisation", "marketing_consent"] as const;
const PASSWORD_KEYS = ["current_password", "new_password"] as const;

type Errors = Partial<Record<string, string>>;
type Result =
  | { intent: "details"; ok: boolean; errors: Errors }
  | { intent: "password"; ok: boolean; errors: Errors }
  | { intent: "delete"; ok: false; errors: Errors };

/** Typed by the client to confirm deleting the account. */
const CONFIRM_WORD = "DELETE";

export async function action({ request }: Route.ActionArgs) {
  const customer = await requireCustomer(request);
  const form = await request.formData();
  const intent = String(form.get("intent") ?? "");
  const done = (result: Result) => data(result, { headers: customer.headers });
  const reached = (status: number) => (status === 0 ? UNREACHABLE : TRY_AGAIN);

  if (intent === "details") {
    const name = String(form.get("name") ?? "").trim();
    if (!name) return done({ intent, ok: false, errors: { name: "Enter your name." } });
    const reply = await customerSend(customer, "PATCH", "/account/me/", {
      name,
      phone: String(form.get("phone") ?? "").trim(),
      organisation: String(form.get("organisation") ?? "").trim(),
      marketing_consent: form.get("marketing_consent") === "on",
    });
    if (reply.status === 200 && customerMeSchema.safeParse(reply.body).success) return done({ intent, ok: true, errors: {} });
    const errors: Errors = reply.status === 400 ? fieldErrors(reply.body, DETAIL_KEYS) : {};
    if (!Object.keys(errors).length) errors.form = firstError(reply.body) ?? reached(reply.status);
    return done({ intent, ok: false, errors });
  }

  if (intent === "password") {
    const current = String(form.get("current_password") ?? "");
    const next = String(form.get("new_password") ?? "");
    const errors: Errors = {};
    if (!current) errors.current_password = "Enter your current password.";
    if (!next) errors.new_password = "Choose a new password.";
    if (Object.keys(errors).length) return done({ intent, ok: false, errors });
    const reply = await customerSend(customer, "POST", "/account/me/password/", {
      current_password: current,
      new_password: next,
    });
    if (reply.status === 204 || reply.status === 200) return done({ intent, ok: true, errors: {} });
    const found: Errors = reply.status === 400 ? fieldErrors(reply.body, PASSWORD_KEYS) : {};
    if (!Object.keys(found).length) found.form = firstError(reply.body) ?? reached(reply.status);
    return done({ intent, ok: false, errors: found });
  }

  if (intent === "delete") {
    const errors: Errors = {};
    if (String(form.get("confirm") ?? "").trim().toUpperCase() !== CONFIRM_WORD) {
      errors.confirm = `Type ${CONFIRM_WORD} to confirm.`;
    }
    const password = String(form.get("password") ?? "");
    if (!password) errors.password = "Enter your password.";
    if (Object.keys(errors).length) return done({ intent, ok: false, errors });
    const reply = await customerSend(customer, "DELETE", "/account/me/", { password });
    if (reply.status === 204) {
      const headers = new Headers({ "Set-Cookie": await endCustomerSession(request) });
      throw redirect("/login?reason=deleted", { headers });
    }
    const found: Errors = reply.status === 400 ? fieldErrors(reply.body, ["password"] as const) : {};
    if (!Object.keys(found).length) found.form = firstError(reply.body) ?? reached(reply.status);
    return done({ intent, ok: false, errors: found });
  }

  throw data("Not found", { status: 404 });
}

export function meta() {
  return [{ title: "My profile | Bezaleel Media Production" }, { name: "robots", content: "noindex" }];
}

function Field({
  id,
  label,
  error,
  hint,
  ...input
}: {
  id: string;
  label: string;
  error?: string;
  hint?: string;
} & React.ComponentProps<"input">) {
  const described = [hint ? `${id}-hint` : "", error ? `${id}-error` : ""].filter(Boolean).join(" ") || undefined;
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} name={id} className="input" aria-invalid={error ? true : undefined} aria-describedby={described} {...input} />
      {hint ? (
        <p id={`${id}-hint`} className="text-sm text-fg-2">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} className="field-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** The outcome line under a form: "Saved." or the form-wide problem, focused so it is heard. */
function Outcome({ result, intent, success }: { result?: Result; intent: Result["intent"]; success: string }) {
  const node = useRef<HTMLParagraphElement>(null);
  const mine = result?.intent === intent ? result : undefined;
  useEffect(() => {
    if (mine && (mine.ok || mine.errors.form)) node.current?.focus();
  }, [mine]);
  if (!mine) return null;
  if (mine.ok) {
    return (
      <p ref={node} tabIndex={-1} role="status" className="dash-success">
        {success}
      </p>
    );
  }
  return mine.errors.form ? (
    <p ref={node} tabIndex={-1} role="alert" className="auth-error">
      {mine.errors.form}
    </p>
  ) : null;
}

export default function Profile({ loaderData, actionData }: Route.ComponentProps) {
  const { me } = loaderData;
  const navigation = useNavigation();
  const busy = navigation.state === "submitting" ? String(navigation.formData?.get("intent") ?? "") : "";
  const errorsFor = (intent: Result["intent"]) => (actionData?.intent === intent && !actionData.ok ? actionData.errors : {});
  const details = errorsFor("details");
  const password = errorsFor("password");
  const removal = errorsFor("delete");
  const passwordForm = useRef<HTMLFormElement>(null);
  // Open when asked for, and still open after a failed delete until "Keep my account".
  const [opened, setOpened] = useState(false);
  const [keptAfter, setKeptAfter] = useState<unknown>(null);
  const deleting = opened || (actionData?.intent === "delete" && keptAfter !== actionData);

  useEffect(() => {
    if (actionData?.intent === "password" && actionData.ok) passwordForm.current?.reset();
  }, [actionData]);

  return (
    <section className="w page-top portal" aria-labelledby="portal-heading">
      <PortalHeader eyebrow="My account" title="Profile" intro="Your details, your password, and your account." />

      <div className="portal-grid">
        <section className="portal-card grid content-start gap-4" aria-labelledby="details-heading">
          <h2 id="details-heading" className="portal-h2">
            Your details
          </h2>
          <Outcome result={actionData} intent="details" success="Saved." />
          <Form method="post" className="grid gap-4" noValidate key={`${me.name}|${me.phone}|${me.organisation}|${me.marketing_consent}`}>
            <input type="hidden" name="intent" value="details" />
            <Field id="name" label="Name" autoComplete="name" required maxLength={150} defaultValue={me.name} error={details.name} />
            <div className="field">
              <span className="text-fg-2">Email</span>
              <p className="break-all">{me.email}</p>
              <p className="text-sm text-fg-2">
                {me.email_verified ? "Confirmed." : "Not confirmed yet. Look for our email, or send the link again from My bookings."}{" "}
                To change your email, message the team.
              </p>
            </div>
            <Field
              id="phone"
              label="Phone (optional)"
              type="tel"
              autoComplete="tel"
              inputMode="tel"
              maxLength={30}
              placeholder="024 123 4567"
              defaultValue={me.phone}
              error={details.phone}
            />
            <Field
              id="organisation"
              label="Organisation (optional)"
              autoComplete="organization"
              maxLength={150}
              defaultValue={me.organisation}
              error={details.organisation}
            />
            <label className="portal-check">
              <input type="checkbox" name="marketing_consent" defaultChecked={me.marketing_consent} />
              <span>Send me occasional news and offers from Bezaleel by email.</span>
            </label>
            <p>
              <button type="submit" className="btn btn-ink" disabled={busy === "details"}>
                {busy === "details" ? "Saving…" : "Save details"}
              </button>
            </p>
          </Form>
        </section>

        <section className="portal-card grid content-start gap-4" aria-labelledby="password-heading">
          <h2 id="password-heading" className="portal-h2">
            Change your password
          </h2>
          <Outcome result={actionData} intent="password" success="Your password has been changed." />
          <Form ref={passwordForm} method="post" className="grid gap-4" noValidate>
            <input type="hidden" name="intent" value="password" />
            <Field
              id="current_password"
              label="Current password"
              type="password"
              autoComplete="current-password"
              required
              error={password.current_password}
            />
            <Field
              id="new_password"
              label="New password"
              type="password"
              autoComplete="new-password"
              required
              hint="At least 8 characters, and not only numbers."
              error={password.new_password}
            />
            <p>
              <button type="submit" className="btn btn-ink" disabled={busy === "password"}>
                {busy === "password" ? "Changing…" : "Change password"}
              </button>
            </p>
          </Form>
        </section>
      </div>

      <section className="portal-card portal-danger grid content-start gap-4" aria-labelledby="delete-heading">
        <div className="grid gap-1.5">
          <h2 id="delete-heading" className="portal-h2">
            Delete your account
          </h2>
          <p className="max-w-[60ch] text-fg-2">
            This signs you out and removes your name, email, phone and messages for good. Bezaleel keeps a record that each
            booking happened, without your details. You can't undo this.
          </p>
        </div>
        {deleting ? (
          <Form method="post" className="grid max-w-[480px] gap-4" noValidate>
            <input type="hidden" name="intent" value="delete" />
            <Outcome result={actionData} intent="delete" success="" />
            <Field
              id="confirm"
              label={`Type ${CONFIRM_WORD} to confirm`}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              required
              error={removal.confirm}
            />
            <Field id="password" label="Your password" type="password" autoComplete="current-password" required error={removal.password} />
            <div className="flex flex-wrap gap-3">
              <button type="submit" className="btn portal-btn-danger" disabled={busy === "delete"}>
                {busy === "delete" ? "Deleting…" : "Delete my account"}
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => {
                  setOpened(false);
                  setKeptAfter(actionData);
                }}>
                Keep my account
              </button>
            </div>
          </Form>
        ) : (
          <p>
            <button type="button" className="btn btn-ghost" onClick={() => setOpened(true)}>
              Delete my account…
            </button>
          </p>
        )}
      </section>
    </section>
  );
}
