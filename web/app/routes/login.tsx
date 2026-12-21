import { useEffect, useRef, type CSSProperties } from "react";
import { Form, redirect, useNavigation, useSearchParams } from "react-router";

import type { Route } from "./+types/login";
import { login } from "~/lib/api/auth.server";
import { afterSignIn, homeFor } from "~/lib/auth/roles";
import { getViewer, signIn } from "~/lib/auth/session.server";
import { siteFromMatches } from "~/lib/root-data";
import { buildMeta } from "~/lib/seo";

/*
 * One sign-in for everyone: clients following a booking, and Bezaleel staff.
 * Nobody picks a role here; the account's role decides where they land.
 */

export const handle = { navTone: "dark" };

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

  // A failed attempt moves focus to the message, so screen readers hear it.
  useEffect(() => {
    if (error) alert.current?.focus();
  }, [error, actionData]);

  return (
    <section className="auth" data-nav-tone="dark" aria-labelledby="login-heading">
      <div className="w grid items-center gap-[clamp(40px,6vw,96px)] lg:grid-cols-[1.1fr_1fr]">
        <div className="grid justify-items-start gap-[clamp(16px,2vw,28px)] text-left">
          <p className="eb !text-d-fg-2">Sign in</p>
          <h1 id="login-heading" className="h1 rise max-w-[10ch]">
            <span style={{ "--i": 0 } as CSSProperties}>Welcome</span>{" "}
            <span style={{ "--i": 1 } as CSSProperties}>back.</span>
          </h1>
          <p className="sub max-w-[34ch]">
            Follow your booking, or pick up where you left off in the studio. We'll take you to the right place.
          </p>
        </div>

        <Form method="post" className="auth-card" aria-describedby={error ? "login-error" : undefined}>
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
              required
              defaultValue={actionData?.email ?? ""}
              aria-invalid={error ? true : undefined}
              className="input"
            />
          </div>

          <div className="field">
            <label htmlFor="password">Password</label>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              aria-invalid={error ? true : undefined}
              className="input"
            />
          </div>

          <button type="submit" className="btn btn-lg btn-ink w-full" disabled={busy}>
            {busy ? "Signing in…" : "Sign in"}
          </button>
        </Form>
      </div>
    </section>
  );
}
