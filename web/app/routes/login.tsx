import { useEffect, useRef, useState } from "react";
import {
  Form,
  Link,
  redirect,
  useNavigation,
  useSearchParams,
} from "react-router";

import type { Route } from "./+types/login";
import { HangingTiles } from "~/components/home/HangingTiles";
import { login } from "~/lib/api/auth.server";
import { afterSignIn, homeFor } from "~/lib/auth/roles";
import { getViewer, signIn } from "~/lib/auth/session.server";
import { buildMeta } from "~/lib/seo";

/*
 * One sign-in for everyone: clients following a booking, and Bezaleel staff.
 * Nobody picks a role here; the account's role decides where they land.
 */

export async function loader({ request }: Route.LoaderArgs) {
  const viewer = await getViewer(request);
  if (viewer)
    throw redirect(
      afterSignIn(viewer.role, new URL(request.url).searchParams.get("next")),
    );
  return null;
}

type Fields = { email?: string; password?: string };
type Failure = { error?: string; fields?: Fields; email: string };

/** A full address: something, @, something, a dot, something. The server checks the rest. */
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function action({ request }: Route.ActionArgs) {
  const form = await request.formData();
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  const next = String(form.get("next") ?? "") || null;

  // Say exactly which field needs fixing, before asking the server.
  const fields: Fields = {};
  if (!email) fields.email = "Enter your email address.";
  else if (!EMAIL.test(email))
    fields.email = "Enter a full email address, like ama@example.com.";
  if (!password) fields.password = "Enter your password.";
  if (fields.email || fields.password)
    return { fields, email } satisfies Failure;

  const result = await login(request, email, password);
  // Answered as a normal page with the message (not a 4xx), like any form
  // that needs correcting. The backend gives one message for a wrong email
  // or password, so nobody can test which emails have accounts.
  if (!result.ok) return { error: result.message, email } satisfies Failure;

  const { access, refresh, user } = result;
  return signIn(
    request,
    { access, refresh, user },
    next ? afterSignIn(user.role, next) : homeFor(user.role),
  );
}

/** Why someone is on the sign-in page, when they didn't choose to be. */
const NOTICES: Record<string, string> = {
  expired:
    "Your session ended, so please sign in again. You'll go straight back to where you were.",
  "no-access":
    "This account no longer has access to the dashboard. If that's a mistake, ask your Administrator.",
  deleted:
    "Your account has been deleted. Thank you for working with Bezaleel.",
  "signed-out": "You've signed out.",
};

export function meta({ matches, location }: Route.MetaArgs) {
  return buildMeta(
    { matches, location },
    { fallbackTitle: "Sign in", noindex: true },
  );
}

export default function Login({ actionData }: Route.ComponentProps) {
  const [params] = useSearchParams();
  const navigation = useNavigation();
  const busy =
    navigation.state !== "idle" && navigation.formAction === "/login";
  const error = actionData?.error;
  const fields = actionData?.fields ?? {};
  const notice = actionData ? undefined : NOTICES[params.get("reason") ?? ""];
  const alert = useRef<HTMLParagraphElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const [showPassword, setShowPassword] = useState(false);

  // After a failed attempt: focus the message (so screen readers hear it) or
  // the first field to fix, and clear the password so it is typed afresh.
  useEffect(() => {
    if (!actionData) return;
    const password = form.current?.querySelector<HTMLInputElement>("#password");
    if (actionData.error) {
      if (password) password.value = "";
      alert.current?.focus();
    } else if (actionData.fields?.email) {
      form.current?.querySelector<HTMLInputElement>("#email")?.focus();
    } else if (actionData.fields?.password) {
      password?.focus();
    }
  }, [actionData]);

  const describe = (id: string, message?: string) =>
    message ? `${id}-error` : undefined;

  return (
    <section className="w page-top auth-split" aria-labelledby="login-heading">
      <div className="auth-form">
        <header className="grid gap-2">
          <h1 id="login-heading" className="auth-title">
            Welcome back
          </h1>
          <p className="text-fg-2">
            Sign in to follow your booking, or to open the studio if you work
            with us.
          </p>
        </header>

        <Form
          ref={form}
          method="post"
          noValidate
          className="grid gap-5"
          aria-describedby={
            error ? "login-error" : notice ? "login-notice" : undefined
          }
        >
          <input type="hidden" name="next" value={params.get("next") ?? ""} />

          {error ? (
            <p
              id="login-error"
              ref={alert}
              tabIndex={-1}
              role="alert"
              className="auth-error"
            >
              {error}
            </p>
          ) : notice ? (
            <p id="login-notice" role="status" className="auth-notice">
              {notice}
            </p>
          ) : null}

          <div className="field">
            <label htmlFor="email">Email address</label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              inputMode="email"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="you@example.com"
              required
              defaultValue={actionData?.email ?? ""}
              aria-invalid={fields.email || error ? true : undefined}
              aria-describedby={describe("email", fields.email)}
              className="input"
            />
            {fields.email ? (
              <p id="email-error" className="field-error">
                {fields.email}
              </p>
            ) : null}
          </div>

          <div className="field">
            <label htmlFor="password">Password</label>
            <div className="relative">
              <input
                id="password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                required
                aria-invalid={fields.password || error ? true : undefined}
                aria-describedby={describe("password", fields.password)}
                className="input pr-20"
              />
              <button
                type="button"
                className="auth-peek"
                aria-controls="password"
                aria-pressed={showPassword}
                onClick={() => setShowPassword((v) => !v)}
              >
                {showPassword ? "Hide" : "Show"}
                <span className="sr-only"> password</span>
              </button>
            </div>
            {fields.password ? (
              <p id="password-error" className="field-error">
                {fields.password}
              </p>
            ) : null}
          </div>

          <button
            type="submit"
            className="btn btn-lg btn-ink mt-1 w-full"
            disabled={busy}
          >
            {busy ? "Signing in…" : "Sign in"}
          </button>

          <p className="text-sm text-fg-2">
            <Link
              to="/reset-password"
              className="font-medium text-fg underline underline-offset-4"
            >
              Forgot your password?
            </Link>{" "}
            Clients can reset it by email. Staff can ask an Administrator.
          </p>
        </Form>

        <p className="text-center text-sm text-fg-2">
          New to Bezaleel?{" "}
          <Link
            to="/signup"
            className="font-medium text-fg underline-offset-4 hover:underline"
          >
            Create an account
          </Link>{" "}
          or{" "}
          <Link
            to="/book"
            className="font-medium text-fg underline-offset-4 hover:underline"
          >
            book a project
          </Link>
        </p>
      </div>

      <aside className="auth-art" aria-hidden="true">
        {/* A crew on set fills the lower panel (demo photo, credited in public/demo/CREDITS.txt). */}
        <img
          className="auth-art-photo"
          src="/demo/crew-1200.webp"
          srcSet="/demo/crew-800.webp 800w, /demo/crew-1200.webp 1200w, /demo/crew-1600.webp 1600w"
          sizes="50vw"
          alt=""
          loading="lazy"
          decoding="async"
        />
        <HangingTiles />
        <p className="auth-art-copy">
          <span className="h3 block">Every booking, in one place.</span>
          <span className="mt-3 block text-d-fg-2">
            Quotes, shoot dates and deliveries for clients. The studio for our
            team.
          </span>
        </p>
      </aside>
    </section>
  );
}
