import { useEffect, useRef } from "react";
import { Form, Link, useNavigation, useSearchParams } from "react-router";

import type { Route } from "./+types/reset-password";
import { AuthField, AuthFrame } from "~/components/portal/AuthFrame";
import { publicAccountPost } from "~/lib/auth/customer.server";
import {
  fieldErrors,
  firstError,
  TRY_AGAIN,
  UNREACHABLE,
} from "~/lib/portal/format";
import { buildMeta } from "~/lib/seo";

/*
 * Forgotten passwords for client accounts, in two steps on one page:
 * without ?uid=&token= it asks for the email and sends a link; with them
 * (the link in the email) it sets the new password.
 *
 * The backend never says whether an email has an account.
 */

export async function loader({ request }: Route.LoaderArgs) {
  const params = new URL(request.url).searchParams;
  return { uid: params.get("uid") ?? "", token: params.get("token") ?? "" };
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Result =
  | { step: "request"; ok: true; message: string }
  | { step: "request"; ok: false; error: string; email: string }
  | { step: "confirm"; ok: true; message: string }
  | {
      step: "confirm";
      ok: false;
      errors: { new_password?: string; token?: string; form?: string };
    };

const failed = (status: number, body: unknown) =>
  status === 0
    ? UNREACHABLE
    : status === 429
      ? "Too many tries from here. Please wait a few minutes and try again."
      : (firstError(body) ?? TRY_AGAIN);

export async function action({ request }: Route.ActionArgs): Promise<Result> {
  const form = await request.formData();
  if (form.get("step") === "confirm") {
    const uid = String(form.get("uid") ?? "");
    const token = String(form.get("token") ?? "");
    const password = String(form.get("new_password") ?? "");
    const again = String(form.get("new_password_again") ?? "");
    if (!password)
      return {
        step: "confirm",
        ok: false,
        errors: { new_password: "Choose a new password." },
      };
    if (password !== again)
      return {
        step: "confirm",
        ok: false,
        errors: { new_password: "The two passwords don't match." },
      };
    const reply = await publicAccountPost(
      request,
      "/account/password-reset/confirm/",
      { uid, token, new_password: password },
    );
    if (reply.status === 200) {
      return {
        step: "confirm",
        ok: true,
        message:
          firstError(reply.body) ??
          "Your password has been changed. You can sign in now.",
      };
    }
    const errors =
      reply.status === 400
        ? fieldErrors(reply.body, ["new_password", "token", "uid"] as const)
        : {};
    const token_ = errors.token ?? errors.uid;
    return {
      step: "confirm",
      ok: false,
      errors: {
        new_password: errors.new_password,
        token: token_,
        form:
          errors.new_password || token_
            ? undefined
            : failed(reply.status, reply.body),
      },
    };
  }

  const email = String(form.get("email") ?? "").trim();
  if (!email)
    return {
      step: "request",
      ok: false,
      error: "Enter your email address.",
      email,
    };
  if (!EMAIL.test(email))
    return {
      step: "request",
      ok: false,
      error: "Enter a full email address, like ama@example.com.",
      email,
    };
  const reply = await publicAccountPost(request, "/account/password-reset/", {
    email,
  });
  if (reply.status === 200) {
    return {
      step: "request",
      ok: true,
      message:
        firstError(reply.body) ??
        "If an account uses that email, we've sent a link to reset the password.",
    };
  }
  return {
    step: "request",
    ok: false,
    error:
      firstError(reply.body, ["email"]) ?? failed(reply.status, reply.body),
    email,
  };
}

export function meta({ matches, location }: Route.MetaArgs) {
  return buildMeta(
    { matches, location },
    { fallbackTitle: "Reset your password", noindex: true },
  );
}

function RequestLink({ result }: { result?: Result }) {
  const navigation = useNavigation();
  const busy = navigation.state !== "idle";
  const mine = result?.step === "request" ? result : undefined;
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (mine && !mine.ok) input.current?.focus();
  }, [mine]);

  if (mine?.ok) {
    return (
      <AuthFrame
        id="reset-heading"
        title="Check your email"
        intro={mine.message}
      >
        <p className="text-fg-2">
          The link works for a few days. Nothing arrived? Check your spam
          folder, or try again.
        </p>
        <Link to="/login" className="btn btn-lg btn-ink w-full">
          Back to sign in
        </Link>
      </AuthFrame>
    );
  }
  const error = mine && !mine.ok ? mine.error : undefined;
  return (
    <AuthFrame
      id="reset-heading"
      title="Forgot your password?"
      intro="Enter the email on your client account and we'll send you a link to choose a new one."
    >
      <Form method="post" noValidate className="grid gap-5">
        <input type="hidden" name="step" value="request" />
        <AuthField
          ref={input}
          id="email"
          label="Email address"
          type="email"
          autoComplete="email"
          inputMode="email"
          autoCapitalize="none"
          spellCheck={false}
          required
          defaultValue={mine && !mine.ok ? mine.email : ""}
          error={error}
        />
        <button
          type="submit"
          className="btn btn-lg btn-ink w-full"
          disabled={busy}
        >
          {busy ? "Sending…" : "Send the link"}
        </button>
        <p className="text-sm text-fg-2">
          Bezaleel staff: ask an Administrator to reset your password.
        </p>
      </Form>
      <p className="text-center text-sm text-fg-2">
        Remembered it?{" "}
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

function ChoosePassword({
  uid,
  token,
  result,
}: {
  uid: string;
  token: string;
  result?: Result;
}) {
  const navigation = useNavigation();
  const busy = navigation.state !== "idle";
  const mine = result?.step === "confirm" ? result : undefined;
  const alert = useRef<HTMLParagraphElement>(null);
  const errors = mine && !mine.ok ? mine.errors : {};
  useEffect(() => {
    if (errors.form || errors.token) alert.current?.focus();
  }, [errors.form, errors.token]);

  if (mine?.ok) {
    return (
      <AuthFrame
        id="reset-heading"
        title="Password changed"
        intro={mine.message}
      >
        <Link to="/login?next=/account" className="btn btn-lg btn-ink w-full">
          Sign in
        </Link>
      </AuthFrame>
    );
  }
  return (
    <AuthFrame
      id="reset-heading"
      title="Choose a new password"
      intro="Pick a password you don't use anywhere else."
    >
      <Form method="post" noValidate className="grid gap-5">
        <input type="hidden" name="step" value="confirm" />
        <input type="hidden" name="uid" value={uid} />
        <input type="hidden" name="token" value={token} />
        {errors.token || errors.form ? (
          <p ref={alert} tabIndex={-1} role="alert" className="auth-error">
            {errors.token ?? errors.form}
            {errors.token ? (
              <>
                {" "}
                <Link
                  to="/reset-password"
                  className="font-medium underline underline-offset-4"
                >
                  Ask for a new link
                </Link>
              </>
            ) : null}
          </p>
        ) : null}
        <AuthField
          id="new_password"
          label="New password"
          type="password"
          autoComplete="new-password"
          required
          hint="At least 8 characters, and not only numbers."
          error={errors.new_password}
        />
        <AuthField
          id="new_password_again"
          label="Type it again"
          type="password"
          autoComplete="new-password"
          required
        />
        <button
          type="submit"
          className="btn btn-lg btn-ink w-full"
          disabled={busy}
        >
          {busy ? "Saving…" : "Save new password"}
        </button>
      </Form>
    </AuthFrame>
  );
}

export default function ResetPassword({
  loaderData,
  actionData,
}: Route.ComponentProps) {
  const [params] = useSearchParams();
  const uid = loaderData.uid || params.get("uid") || "";
  const token = loaderData.token || params.get("token") || "";
  return uid && token ? (
    <ChoosePassword uid={uid} token={token} result={actionData} />
  ) : (
    <RequestLink result={actionData} />
  );
}
