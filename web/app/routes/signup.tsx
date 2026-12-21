import { useEffect, useRef } from "react";
import { Form, Link, redirect, useNavigation } from "react-router";

import type { Route } from "./+types/signup";
import { AuthField, AuthFrame } from "~/components/portal/AuthFrame";
import { publicAccountPost } from "~/lib/auth/customer.server";
import { homeFor } from "~/lib/auth/roles";
import { getViewer } from "~/lib/auth/session.server";
import {
  fieldErrors,
  firstError,
  TRY_AGAIN,
  UNREACHABLE,
} from "~/lib/portal/format";
import { buildMeta } from "~/lib/seo";

/*
 * /signup: a client account, so people who book can follow their project.
 * Booking never needs one. The backend answers the same way whether or not
 * the email already has an account, and emails a confirmation link.
 */

export async function loader({ request }: Route.LoaderArgs) {
  const viewer = await getViewer(request);
  if (viewer) throw redirect(homeFor(viewer.role));
  const email = new URL(request.url).searchParams.get("email") ?? "";
  return { email: email.slice(0, 254) };
}

const KEYS = ["name", "email", "phone", "organisation", "password"] as const;
type Errors = Partial<Record<(typeof KEYS)[number] | "form", string>>;
type Values = Record<"name" | "email" | "phone" | "organisation", string> & {
  marketing: boolean;
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function action({ request }: Route.ActionArgs) {
  const form = await request.formData();
  const values: Values = {
    name: String(form.get("name") ?? "").trim(),
    email: String(form.get("email") ?? "").trim(),
    phone: String(form.get("phone") ?? "").trim(),
    organisation: String(form.get("organisation") ?? "").trim(),
    marketing: form.get("marketing_consent") === "on",
  };
  const password = String(form.get("password") ?? "");

  const errors: Errors = {};
  if (!values.name) errors.name = "Enter your name.";
  if (!values.email) errors.email = "Enter your email address.";
  else if (!EMAIL.test(values.email))
    errors.email = "Enter a full email address, like ama@example.com.";
  if (!password) errors.password = "Choose a password.";
  if (Object.keys(errors).length) return { ok: false as const, errors, values };

  const reply = await publicAccountPost(request, "/account/register/", {
    name: values.name,
    email: values.email,
    phone: values.phone,
    organisation: values.organisation,
    password,
    marketing_consent: values.marketing,
  });
  if (reply.status === 201) {
    return {
      ok: true as const,
      message:
        firstError(reply.body) ??
        "Thanks! Check your email to confirm your address.",
      email: values.email,
    };
  }
  const found: Errors =
    reply.status === 400 ? fieldErrors(reply.body, KEYS) : {};
  if (!Object.keys(found).length) {
    found.form =
      reply.status === 0
        ? UNREACHABLE
        : reply.status === 429
          ? "Too many tries from here. Please wait a few minutes and try again."
          : (firstError(reply.body) ?? TRY_AGAIN);
  }
  return { ok: false as const, errors: found, values };
}

export function meta({ matches, location }: Route.MetaArgs) {
  return buildMeta(
    { matches, location },
    { fallbackTitle: "Create an account", noindex: true },
  );
}

export default function Signup({
  loaderData,
  actionData,
}: Route.ComponentProps) {
  const navigation = useNavigation();
  const busy =
    navigation.state !== "idle" && navigation.formAction === "/signup";
  const errors: Errors = actionData && !actionData.ok ? actionData.errors : {};
  const values = actionData && !actionData.ok ? actionData.values : undefined;
  const alert = useRef<HTMLParagraphElement>(null);
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (!actionData || actionData.ok) return;
    if (actionData.errors.form) alert.current?.focus();
    else {
      const first = KEYS.find((k) => actionData.errors[k]);
      if (first)
        form.current?.querySelector<HTMLInputElement>(`#${first}`)?.focus();
    }
  }, [actionData]);

  if (actionData?.ok) {
    return (
      <AuthFrame
        id="signup-heading"
        title="Check your email"
        intro={actionData.message}
      >
        <div className="grid gap-4">
          <p role="status">
            We sent a link to{" "}
            <span className="font-medium break-all">{actionData.email}</span>.
            Open it to confirm your address. Bookings you made as a guest with
            that email then appear in your account.
          </p>
          <p className="text-fg-2">
            You can sign in now. Nothing arrived after a few minutes? Check your
            spam folder.
          </p>
          <Link to="/login" className="btn btn-lg btn-ink w-full">
            Sign in
          </Link>
        </div>
      </AuthFrame>
    );
  }

  return (
    <AuthFrame
      id="signup-heading"
      title="Create an account"
      intro="Follow your bookings, read quotes and message the team. You don't need an account to book."
    >
      <Form ref={form} method="post" noValidate className="grid gap-5">
        {errors.form ? (
          <p ref={alert} tabIndex={-1} role="alert" className="auth-error">
            {errors.form}
          </p>
        ) : null}
        <AuthField
          id="name"
          label="Your name"
          autoComplete="name"
          required
          maxLength={150}
          defaultValue={values?.name}
          error={errors.name}
        />
        <AuthField
          id="email"
          label="Email address"
          type="email"
          autoComplete="email"
          inputMode="email"
          autoCapitalize="none"
          spellCheck={false}
          required
          defaultValue={values?.email ?? loaderData.email}
          hint="Use the email you booked with, so we can link your bookings."
          error={errors.email}
        />
        <AuthField
          id="phone"
          label="Phone (optional)"
          type="tel"
          autoComplete="tel"
          inputMode="tel"
          maxLength={30}
          placeholder="024 123 4567"
          defaultValue={values?.phone}
          error={errors.phone}
        />
        <AuthField
          id="organisation"
          label="Organisation (optional)"
          autoComplete="organization"
          maxLength={150}
          defaultValue={values?.organisation}
          error={errors.organisation}
        />
        <AuthField
          id="password"
          label="Password"
          type="password"
          autoComplete="new-password"
          required
          hint="At least 8 characters, and not only numbers."
          error={errors.password}
        />
        <label className="portal-check">
          <input
            type="checkbox"
            name="marketing_consent"
            defaultChecked={values?.marketing}
          />
          <span>
            Send me occasional news and offers from Bezaleel by email.
          </span>
        </label>
        <button
          type="submit"
          className="btn btn-lg btn-ink w-full"
          disabled={busy}
        >
          {busy ? "Creating your account…" : "Create account"}
        </button>
      </Form>
      <p className="text-center text-sm text-fg-2">
        Already have an account?{" "}
        <Link
          to="/login"
          className="font-medium text-fg underline-offset-4 hover:underline"
        >
          Sign in
        </Link>
      </p>
    </AuthFrame>
  );
}
