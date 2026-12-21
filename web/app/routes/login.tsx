import { useEffect, useRef, useState } from "react";
import { Form, Link, redirect, useNavigation, useSearchParams } from "react-router";

import type { Route } from "./+types/login";
import { HangingTiles } from "~/components/home/HangingTiles";
import { login } from "~/lib/api/auth.server";
import { afterSignIn, homeFor } from "~/lib/auth/roles";
import { getViewer, signIn } from "~/lib/auth/session.server";
import { siteFromMatches } from "~/lib/root-data";
import { buildMeta } from "~/lib/seo";

/*
 * One sign-in for everyone: clients following a booking, and Bezaleel staff.
 * Nobody picks a role here; the account's role decides where they land.
 */

export async function loader({ request }: Route.LoaderArgs) {
  const viewer = await getViewer(request);
  if (viewer) throw redirect(afterSignIn(viewer.role, new URL(request.url).searchParams.get("next")));
  return null;
}

export async function action({ request }: Route.ActionArgs) {
  const form = await request.formData();
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  const next = String(form.get("next") ?? "") || null;

  if (!email || !password) {
    return { error: "Enter your email address and password.", email };
  }

  const result = await login(email, password);
  // Answered as a normal page with the message (not a 4xx), like any form
  // that needs correcting.
  if (!result.ok) return { error: result.message, email };

  const { access, refresh, user } = result;
  return signIn(request, { access, refresh, user }, next ? afterSignIn(user.role, next) : homeFor(user.role));
}

export function meta({ matches }: Route.MetaArgs) {
  return [
    ...buildMeta({ site: siteFromMatches(matches), fallbackTitle: "Sign in" }),
    { name: "robots", content: "noindex" },
  ];
}

export default function Login({ actionData }: Route.ComponentProps) {
  const [params] = useSearchParams();
  const navigation = useNavigation();
  const busy = navigation.state !== "idle" && navigation.formAction === "/login";
  const error = actionData?.error;
  const alert = useRef<HTMLParagraphElement>(null);
  const [showPassword, setShowPassword] = useState(false);

  // A failed attempt moves focus to the message, so screen readers hear it.
  useEffect(() => {
    if (error) alert.current?.focus();
  }, [error, actionData]);

  return (
    <section className="w page-top auth-split" aria-labelledby="login-heading">
      <div className="auth-form">
        <header className="grid gap-2">
          <h1 id="login-heading" className="auth-title">
            Welcome back
          </h1>
          <p className="text-fg-2">Sign in to follow your booking, or to open the studio if you work with us.</p>
        </header>

        <Form method="post" className="grid gap-5" aria-describedby={error ? "login-error" : undefined}>
          <input type="hidden" name="next" value={params.get("next") ?? ""} />

          {error ? (
            <p id="login-error" ref={alert} tabIndex={-1} role="alert" className="auth-error">
              {error}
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
              placeholder="you@example.com"
              required
              defaultValue={actionData?.email ?? ""}
              aria-invalid={error ? true : undefined}
              className="input"
            />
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
                aria-invalid={error ? true : undefined}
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
              </button>
            </div>
          </div>

          <button type="submit" className="btn btn-lg btn-ink mt-1 w-full" disabled={busy}>
            {busy ? "Signing in…" : "Sign in"}
          </button>
        </Form>

        <p className="text-center text-sm text-fg-2">
          New to Bezaleel?{" "}
          <Link to="/book" className="font-medium text-fg underline-offset-4 hover:underline">
            Book a project
          </Link>
        </p>
      </div>

      <aside className="auth-art" aria-hidden="true">
        <HangingTiles />
        <p className="auth-art-copy">
          <span className="h3 block">Every booking, in one place.</span>
          <span className="mt-3 block text-d-fg-2">Quotes, shoot dates and deliveries for clients. The studio for our team.</span>
        </p>
      </aside>
    </section>
  );
}
