import { useEffect, useRef } from "react";
import { data, Form, Link, useNavigation } from "react-router";

import type { Route } from "./+types/account";
import { PortalHeader } from "~/components/portal/PortalHeader";
import { SmartLink } from "~/components/layout/SmartLink";
import { ApiError } from "~/lib/api/client.server";
import { customerGet, customerSend, requireCustomer } from "~/lib/auth/customer.server";
import { firstName } from "~/lib/dashboard/format";
import { bookingStatus, firstError, longDate, UNREACHABLE } from "~/lib/portal/format";
import { bookingListSchema, type Booking } from "~/lib/portal/schemas";

/*
 * /account: the client portal's home. Who is signed in, a reminder to
 * confirm their email (bookings made as a guest appear once they do), and
 * every booking with where it stands. Staff are sent to their dashboard.
 */

export async function loader({ request }: Route.LoaderArgs) {
  const customer = await requireCustomer(request);
  let bookings: Booking[] | null = null;
  try {
    bookings = await customerGet(customer, "/account/bookings/", bookingListSchema);
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    console.error("[portal] bookings failed:", error);
  }
  return data(
    {
      name: firstName(customer.me.name, customer.me.email),
      email: customer.me.email,
      verified: customer.me.email_verified,
      bookings,
    },
    { headers: customer.headers },
  );
}

type Result = { ok: boolean; message: string };

export async function action({ request }: Route.ActionArgs) {
  const customer = await requireCustomer(request);
  const form = await request.formData();
  if (form.get("intent") !== "resend") throw data("Not found", { status: 404 });
  const reply = await customerSend(customer, "POST", "/account/verify-email/resend/");
  const result: Result =
    reply.status === 200
      ? { ok: true, message: firstError(reply.body) ?? "We've sent a new confirmation link." }
      : reply.status === 0
        ? { ok: false, message: UNREACHABLE }
        : reply.status === 429
          ? { ok: false, message: "We've sent a few links already. Please wait a little and try again." }
          : { ok: false, message: firstError(reply.body) ?? "We couldn't send the link. Please try again." };
  return data(result, { headers: customer.headers });
}

export function meta() {
  return [{ title: "My bookings | Bezaleel Media Production" }, { name: "robots", content: "noindex" }];
}

function VerifyNotice({ email, result }: { email: string; result?: Result }) {
  const navigation = useNavigation();
  const sending = navigation.state === "submitting" && navigation.formData?.get("intent") === "resend";
  const said = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (result) said.current?.focus();
  }, [result]);

  return (
    <section className="portal-notice" aria-labelledby="verify-heading">
      <div className="grid gap-1.5">
        <h2 id="verify-heading" className="font-medium">
          Please confirm your email
        </h2>
        <p className="text-fg-2">
          We sent a link to <span className="break-all text-fg">{email}</span>. Once you confirm it, any bookings you made
          as a guest with that address show up here too.
        </p>
        {result ? (
          <p ref={said} tabIndex={-1} role={result.ok ? "status" : "alert"} className={result.ok ? "font-medium" : "auth-error"}>
            {result.message}
          </p>
        ) : null}
      </div>
      <Form method="post">
        <input type="hidden" name="intent" value="resend" />
        <button type="submit" className="btn btn-ghost" disabled={sending}>
          {sending ? "Sending…" : "Send the link again"}
        </button>
      </Form>
    </section>
  );
}

function BookingRow({ booking }: { booking: Booking }) {
  const date = longDate(booking.preferred_date);
  const what = booking.service?.title || (booking.kind === "contact" ? "Your message" : "Your booking");
  return (
    <li>
      <Link to={`/account/bookings/${encodeURIComponent(booking.reference)}`} className="portal-booking">
        <span className="min-w-0">
          <span className="block font-medium break-words">{what}</span>
          <span className="block text-sm text-fg-2">
            <span className="ref">{booking.reference}</span>
            {date ? ` · ${date}` : ""}
            {booking.location ? ` · ${booking.location}` : ""}
          </span>
        </span>
        <span className="status-chip" data-status={booking.status}>
          {bookingStatus(booking.status, booking.status_label)}
        </span>
      </Link>
    </li>
  );
}

export default function Account({ loaderData, actionData }: Route.ComponentProps) {
  const { name, email, verified, bookings } = loaderData;
  return (
    <section className="w page-top portal portal-page" aria-labelledby="portal-heading">
      <PortalHeader
        title={`Hello, ${name}.`}
        intro="Follow each booking and talk to the team in one place."
        actions={
          bookings?.length ? (
            <SmartLink to="/book" className="btn btn-primary">
              Book another project
            </SmartLink>
          ) : null
        }
      />

      {!verified ? <VerifyNotice email={email} result={actionData} /> : null}

      <section className="grid content-start gap-2" aria-labelledby="bookings-heading">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 id="bookings-heading" className="portal-h2">
            My bookings
          </h2>
          {bookings?.length ? <span className="text-sm text-fg-2">{bookings.length}</span> : null}
        </div>
        {bookings === null ? (
          <p role="alert" className="auth-error">
            We couldn't load your bookings just now. Refresh the page to try again.
          </p>
        ) : bookings.length ? (
          <ul className="portal-bookings">
            {bookings.map((b) => (
              <BookingRow key={b.reference} booking={b} />
            ))}
          </ul>
        ) : (
          <div className="grid justify-items-start gap-4 py-2">
            <p className="text-fg-2">
              {verified
                ? "No bookings yet. When you book a project, you can follow it here."
                : "No bookings yet. Bookings you made as a guest appear once you confirm your email."}
            </p>
            <SmartLink to="/book" className="btn btn-ink">
              Book a project
            </SmartLink>
          </div>
        )}
      </section>
    </section>
  );
}
