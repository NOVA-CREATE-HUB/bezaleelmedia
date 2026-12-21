import { useEffect, useRef } from "react";
import { data, Form, useNavigation } from "react-router";

import type { Route } from "./+types/account";
import { DashboardError } from "~/components/dashboard/DashboardError";
import { staffSend } from "~/lib/api/staff.server";
import { ROLE_LABELS } from "~/lib/auth/roles";
import { requireStaff } from "~/lib/auth/session.server";

/*
 * /dashboard/account, for every role: who you are and a password change
 * (POST /dashboard/me/password/). The backend checks the current password
 * and runs Django's password rules; its messages are shown as they come.
 */

export async function loader({ request }: Route.LoaderArgs) {
  const { me, headers } = await requireStaff(request);
  return data({ me: { name: me.name, email: me.email, role: me.role } }, { headers });
}

type Errors = { current?: string; next?: string[]; confirm?: string; form?: string };
type ActionResult = { ok: true } | { ok: false; errors: Errors };

const list = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : typeof value === "string" ? [value] : [];

export async function action({ request }: Route.ActionArgs) {
  const staff = await requireStaff(request);
  const form = await request.formData();
  const current = String(form.get("current_password") ?? "");
  const next = String(form.get("new_password") ?? "");
  const confirm = String(form.get("confirm_password") ?? "");

  const errors: Errors = {};
  if (!current) errors.current = "Enter your current password.";
  if (!next) errors.next = ["Enter a new password."];
  else if (next !== confirm) errors.confirm = "The two new passwords don't match.";
  if (Object.keys(errors).length) return data<ActionResult>({ ok: false, errors }, { headers: staff.headers });

  let reply: { status: number; body: unknown };
  try {
    reply = await staffSend(staff, "POST", "/dashboard/me/password/", { current_password: current, new_password: next });
  } catch (error) {
    console.error("[account] password change unreachable:", error);
    return data<ActionResult>(
      { ok: false, errors: { form: "We couldn't reach the studio server. Please try again in a moment." } },
      { headers: staff.headers },
    );
  }

  if (reply.status === 204 || reply.status === 200) return data<ActionResult>({ ok: true }, { headers: staff.headers });

  const body = (reply.body ?? {}) as Record<string, unknown>;
  const failed: Errors = {
    current: list(body.current_password)[0],
    next: list(body.new_password),
    form: list(body.non_field_errors)[0] ?? list(body.detail)[0],
  };
  if (!failed.current && !failed.next?.length && !failed.form) {
    failed.form = "Your password wasn't changed. Please try again.";
  }
  return data<ActionResult>({ ok: false, errors: failed }, { headers: staff.headers });
}

export function meta() {
  return [{ title: "Account | Bezaleel Studio" }, { name: "robots", content: "noindex" }];
}

function FieldError({ id, messages }: { id: string; messages: string[] }) {
  if (!messages.length) return null;
  return (
    <div id={id} className="field-error">
      {messages.map((m) => (
        <p key={m}>{m}</p>
      ))}
    </div>
  );
}

export default function Account({ loaderData, actionData }: Route.ComponentProps) {
  const { me } = loaderData;
  const navigation = useNavigation();
  const busy = navigation.state === "submitting" && navigation.formAction === "/dashboard/account";
  const form = useRef<HTMLFormElement>(null);
  const done = useRef<HTMLParagraphElement>(null);
  const formError = useRef<HTMLParagraphElement>(null);

  const errors: Errors = actionData && !actionData.ok ? actionData.errors : {};
  const current = errors.current ? [errors.current] : [];
  const next = errors.next ?? [];
  const confirm = errors.confirm ? [errors.confirm] : [];

  // Success clears the form and announces it; a failure moves focus to the
  // first field that needs fixing (or the message above the form).
  useEffect(() => {
    if (!actionData) return;
    if (actionData.ok) {
      form.current?.reset();
      done.current?.focus();
      return;
    }
    const e = actionData.errors;
    if (e.form) formError.current?.focus();
    else if (e.current) form.current?.querySelector<HTMLInputElement>("#current_password")?.focus();
    else if (e.next?.length) form.current?.querySelector<HTMLInputElement>("#new_password")?.focus();
    else if (e.confirm) form.current?.querySelector<HTMLInputElement>("#confirm_password")?.focus();
  }, [actionData]);

  return (
    <div className="grid gap-[clamp(16px,2vw,24px)]">
      <header className="dash-head">
        <div>
          <p className="site-kicker">Account</p>
          <h1 className="dash-title">Your account</h1>
          <p className="dash-head-sub">Your sign-in details. Only an Administrator can change your role.</p>
        </div>
      </header>

      <div className="dash-grid">
        <section className="panel grid content-start gap-4" aria-labelledby="profile">
          <h2 id="profile" className="dash-h2">
            Profile
          </h2>
          <dl>
            <div className="field-row">
              <dt className="text-fg-2">Name</dt>
              <dd className="min-w-0 break-words">{me.name || "Not set"}</dd>
            </div>
            <div className="field-row">
              <dt className="text-fg-2">Email</dt>
              <dd className="min-w-0 break-all">{me.email}</dd>
            </div>
            <div className="field-row">
              <dt className="text-fg-2">Role</dt>
              <dd>
                <span className="role-chip" data-role={me.role}>
                  {ROLE_LABELS[me.role]}
                </span>
              </dd>
            </div>
          </dl>
        </section>

        <section className="panel grid content-start gap-4" aria-labelledby="password">
          <h2 id="password" className="dash-h2">
            Change password
          </h2>

          {actionData?.ok ? (
            <p ref={done} tabIndex={-1} role="status" className="dash-success">
              Your password is changed. Use the new one next time you sign in.
            </p>
          ) : null}
          {errors.form ? (
            <p ref={formError} tabIndex={-1} role="alert" className="auth-error">
              {errors.form}
            </p>
          ) : null}

          <Form ref={form} method="post" noValidate className="grid gap-4">
            <div className="field">
              <label htmlFor="current_password">Current password</label>
              <input
                id="current_password"
                name="current_password"
                type="password"
                autoComplete="current-password"
                className="input"
                aria-invalid={current.length ? true : undefined}
                aria-describedby={current.length ? "current_password-error" : undefined}
              />
              <FieldError id="current_password-error" messages={current} />
            </div>
            <div className="field">
              <label htmlFor="new_password">New password</label>
              <input
                id="new_password"
                name="new_password"
                type="password"
                autoComplete="new-password"
                className="input"
                aria-invalid={next.length ? true : undefined}
                aria-describedby={`new_password-hint${next.length ? " new_password-error" : ""}`}
              />
              <p id="new_password-hint" className="text-sm text-fg-2">
                At least 8 characters, not only numbers, not a common password, and not like your name or email.
              </p>
              <FieldError id="new_password-error" messages={next} />
            </div>
            <div className="field">
              <label htmlFor="confirm_password">Type the new password again</label>
              <input
                id="confirm_password"
                name="confirm_password"
                type="password"
                autoComplete="new-password"
                className="input"
                aria-invalid={confirm.length ? true : undefined}
                aria-describedby={confirm.length ? "confirm_password-error" : undefined}
              />
              <FieldError id="confirm_password-error" messages={confirm} />
            </div>
            <div>
              <button type="submit" className="btn btn-ink" disabled={busy}>
                {busy ? "Changing…" : "Change password"}
              </button>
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
