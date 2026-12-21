import { Link } from "react-router";

import type { Route } from "./+types/verify-email";
import { AuthFrame } from "~/components/portal/AuthFrame";
import { publicAccountPost } from "~/lib/auth/customer.server";
import { getViewer } from "~/lib/auth/session.server";
import { firstError, UNREACHABLE } from "~/lib/portal/format";
import { buildMeta } from "~/lib/seo";

/*
 * The link in the confirmation email (?token=). Confirming links any
 * bookings made as a guest with the same email to the account.
 */

type Outcome = { ok: true; linked: number } | { ok: false; message: string };

export async function loader({ request }: Route.LoaderArgs) {
  const token = new URL(request.url).searchParams.get("token")?.trim() ?? "";
  const signedIn = Boolean(await getViewer(request));
  if (!token) {
    return {
      signedIn,
      outcome: {
        ok: false,
        message:
          "This link is missing its code. Open the link from your email again.",
      } satisfies Outcome,
    };
  }
  const reply = await publicAccountPost(request, "/account/verify-email/", {
    token,
  });
  if (reply.status === 200) {
    const linked = Number(
      (reply.body as { linked_bookings?: unknown } | null)?.linked_bookings ??
        0,
    );
    return {
      signedIn,
      outcome: {
        ok: true,
        linked: Number.isFinite(linked) ? linked : 0,
      } satisfies Outcome,
    };
  }
  const message =
    reply.status === 0
      ? UNREACHABLE
      : (firstError(reply.body, ["token"]) ??
        "This link has expired. Sign in and ask for a new one.");
  return { signedIn, outcome: { ok: false, message } satisfies Outcome };
}

export function meta({ matches, location }: Route.MetaArgs) {
  return buildMeta(
    { matches, location },
    { fallbackTitle: "Confirm your email", noindex: true },
  );
}

export default function VerifyEmail({ loaderData }: Route.ComponentProps) {
  const { outcome, signedIn } = loaderData;
  const next = signedIn
    ? { to: "/account", label: "Go to my bookings" }
    : { to: "/login?next=/account", label: "Sign in" };

  if (outcome.ok) {
    const linked =
      outcome.linked === 1
        ? "We found 1 earlier booking made with this email and added it to your account."
        : outcome.linked > 1
          ? `We found ${outcome.linked} earlier bookings made with this email and added them to your account.`
          : "Your bookings will show in your account.";
    return (
      <AuthFrame
        id="verify-heading"
        title="Your email is confirmed"
        intro="Thank you. Your account is ready."
      >
        <p role="status">{linked}</p>
        <Link to={next.to} className="btn btn-lg btn-ink w-full">
          {next.label}
        </Link>
      </AuthFrame>
    );
  }
  return (
    <AuthFrame
      id="verify-heading"
      title="We couldn't confirm your email"
      intro={outcome.message}
    >
      <p className="text-fg-2">
        Sign in, and use "Send the link again" on your bookings page. Each new
        link works for a few days.
      </p>
      <Link to={next.to} className="btn btn-lg btn-ink w-full">
        {next.label}
      </Link>
    </AuthFrame>
  );
}
