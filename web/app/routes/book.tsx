import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Form, useNavigation, useSearchParams } from "react-router";

import type { Route } from "./+types/book";
import { getViewer } from "~/lib/auth/session.server";
import { SmartLink } from "~/components/layout/SmartLink";
import {
  Consent,
  FieldError,
  FormAlert,
  Honeypot,
  PillChoice,
  SentPanel,
  TextArea,
  TextField,
} from "~/components/forms/Fields";
import {
  readEnquiry,
  todayInAccra,
  type EnquiryValues,
} from "~/components/forms/enquiry";
import { PageHero } from "~/components/page/PageHero";
import { apiGet } from "~/lib/api/client.server";
import { sendEnquiry } from "~/lib/api/enquiries.server";
import { enquiryOptionsSchema } from "~/lib/api/schemas";
import { buildMeta } from "~/lib/seo";

export const handle = { navTone: "dark" };

export async function loader() {
  return { options: await apiGet("/enquiries/options/", enquiryOptionsSchema) };
}

type ActionData =
  | {
      ok: true;
      reference: string;
      name: string;
      email: string;
      signedIn: boolean;
    }
  | {
      ok: false;
      values: EnquiryValues;
      fieldErrors: Record<string, string>;
      formError: string;
    };

export async function action({
  request,
}: Route.ActionArgs): Promise<ActionData> {
  const { values, body } = readEnquiry(await request.formData(), "booking");
  const result = await sendEnquiry(request, body);
  if (result.ok) {
    // Guests are invited to make an account to follow the booking; signed-in clients already can.
    const signedIn = (await getViewer(request)) !== null;
    return {
      ok: true,
      reference: result.reference,
      name: values.name,
      email: values.email,
      signedIn,
    };
  }
  return {
    ok: false,
    values,
    fieldErrors: result.fieldErrors,
    formError: result.formError ?? "Please check the highlighted fields.",
  };
}

export function meta({ matches, location }: Route.MetaArgs) {
  return buildMeta(
    { matches, location },
    {
      fallbackTitle: "Book a project",
      fallbackDescription:
        "Tell us the service, date, location and budget. We reply within one working day with questions, a plan and a quote in cedis.",
      crumbs: [{ name: "Book a project", path: "/book" }],
    },
  );
}

const NEXT = [
  "We read every brief ourselves, usually the same day.",
  "Within one working day you get questions, a plan and a quote in cedis.",
  "A short call to settle dates, crew and locations.",
  "A deposit confirms the booking, and your shoot date is held.",
];

const NOTES: [string, string][] = [
  ["We travel.", "Anywhere in Ghana, and across West Africa by arrangement."],
  [
    "Short notice is fine.",
    "Tell us the date and we will say honestly if we can do it well.",
  ],
  ["Quotes are in cedis.", "Itemised, with nothing added after you agree."],
  [
    "Your details stay with us.",
    "We use them only to reply about this enquiry.",
  ],
];

const STEPS = [
  "What do you need?",
  "When and where?",
  "What is the budget?",
  "Tell us about it",
  "How do we reach you?",
];
const SHORT = [
  "Service",
  "Date and place",
  "Budget",
  "The project",
  "Your details",
];

/** Which steps have an answer, read straight from the form so it also counts restored values. */
function readProgress(form: HTMLFormElement): boolean[] {
  const data = new FormData(form);
  const has = (name: string) => String(data.get(name) ?? "").trim() !== "";
  const email = String(data.get("email") ?? "").trim();
  return [
    has("service"),
    has("preferred_date") || has("location"),
    has("budget"),
    has("description"),
    has("name") && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),
  ];
}

/** How far through the brief the customer is: a bar, a count and the steps, each a jump link. */
function Progress({ done, compact }: { done: boolean[]; compact?: boolean }) {
  const count = done.filter(Boolean).length;
  const current = done.indexOf(false);
  const label =
    count === STEPS.length
      ? "All set. Send it when you are ready."
      : `Next: ${SHORT[current]}`;
  return (
    <div
      className={compact ? "book-progress book-progress-bar" : "book-progress"}
    >
      <div className="book-progress-top">
        <span className="book-progress-title">
          {compact ? label : "Your brief"}
        </span>
        <span className="book-progress-count">
          {count} of {STEPS.length}
        </span>
      </div>
      <div className="book-progress-track" aria-hidden="true">
        <span style={{ width: `${(count / STEPS.length) * 100}%` }} />
      </div>
      {compact ? null : (
        <>
          <ol className="book-progress-list">
            {SHORT.map((title, i) => (
              <li
                key={title}
                data-done={done[i] || undefined}
                data-current={i === current || undefined}
              >
                <a href={`#book-step-${i + 1}`}>
                  <span className="book-progress-mark" aria-hidden="true" />
                  {title}
                  <span className="sr-only">{done[i] ? " (done)" : ""}</span>
                </a>
              </li>
            ))}
          </ol>
          <p className="book-progress-note">{label}</p>
        </>
      )}
    </div>
  );
}

/** One numbered part of the form: a number, a short question, then its fields. */
function Step({
  n,
  hint,
  single,
  done,
  children,
}: {
  n: number;
  hint?: string;
  single?: boolean;
  done?: boolean;
  children: ReactNode;
}) {
  const id = `book-step-${n}`;
  const title = STEPS[n - 1];
  return (
    // `single`: one field whose own label repeats the question, so it is kept for screen readers only.
    <section
      className="book-step"
      id={id}
      data-single={single || undefined}
      data-done={done || undefined}
      aria-labelledby={`${id}-title`}
    >
      <div className="book-step-head">
        <span className="book-step-n" aria-hidden="true">
          <span>{n}</span>
        </span>
        <div>
          <h2 id={`${id}-title`} className="book-step-title">
            {title}
          </h2>
          {hint ? <p className="text-sm text-fg-2">{hint}</p> : null}
        </div>
      </div>
      <div className="book-step-body">{children}</div>
    </section>
  );
}

export default function Book({ loaderData, actionData }: Route.ComponentProps) {
  const { options } = loaderData;
  const [params] = useSearchParams();
  const navigation = useNavigation();
  const busy = navigation.state === "submitting";
  const failed = actionData && !actionData.ok ? actionData : null;
  const values = failed?.values;
  const errors = failed?.fieldErrors ?? {};
  const wanted = params.get("service") ?? "";
  const preselected =
    values?.service ??
    (options.services.some((s) => s.slug === wanted) ? wanted : "");

  const sent = actionData?.ok ? actionData : null;

  const formRef = useRef<HTMLFormElement>(null);
  const [done, setDone] = useState<boolean[]>(() => STEPS.map(() => false));
  const track = useCallback(() => {
    if (formRef.current) setDone(readProgress(formRef.current));
  }, []);
  useEffect(track, [track, actionData]);

  return (
    <>
      <PageHero
        eyebrow="Start a project"
        title="Book a project"
        sub={
          options.booking_intro ||
          "Tell us what you are planning. We reply within one working day."
        }
      />

      <section className="w book" aria-label="Booking form">
        <div className="book-layout">
          {sent ? (
            <div className="book-sent">
              <SentPanel
                reference={sent.reference}
                title={`Thank you${sent.name ? `, ${sent.name.split(" ")[0]}` : ""}. Your brief is with us.`}
              >
                <p className="text-fg-2">
                  We have emailed you a copy. Keep the reference handy: it is
                  how we find your booking if you call or message us.
                </p>
                {sent.signedIn ? (
                  <p className="text-fg-2">
                    You can follow it, message us and answer quotes from{" "}
                    <SmartLink
                      to="/account"
                      className="font-medium text-fg underline underline-offset-4"
                    >
                      your account
                    </SmartLink>
                    .
                  </p>
                ) : (
                  <p className="text-fg-2">
                    Want to follow it as it moves, message the team and answer
                    quotes online?{" "}
                    <SmartLink
                      to={`/signup?email=${encodeURIComponent(sent.email)}`}
                      className="font-medium text-fg underline underline-offset-4"
                    >
                      Create an account
                    </SmartLink>{" "}
                    with the same email and this booking will be waiting there.
                  </p>
                )}
                <p className="flex flex-wrap gap-3">
                  <SmartLink to="/portfolio" className="btn btn-ink">
                    Browse our work
                  </SmartLink>
                  <SmartLink to="/" className="btn btn-soft">
                    Back to the home page
                  </SmartLink>
                </p>
              </SentPanel>
            </div>
          ) : (
            <Form
              ref={formRef}
              method="post"
              className="book-form"
              data-track-form="booking"
              noValidate
              aria-label="Tell us about your project"
              onChange={track}
              onInput={track}
            >
              <Progress done={done} compact />
              <FormAlert message={failed?.formError} trigger={actionData} />

              <Step
                n={1}
                done={done[0]}
                hint="Pick the closest fit. We can mix services in the quote."
              >
                <fieldset
                  className="field"
                  aria-describedby={
                    errors.service ? "service-error" : undefined
                  }
                >
                  <legend className="sr-only">Service</legend>
                  <div className="book-services">
                    {options.services.map((service) => (
                      <label key={service.slug} className="book-service">
                        <input
                          type="radio"
                          name="service"
                          value={service.slug}
                          defaultChecked={preselected === service.slug}
                          required
                          aria-invalid={errors.service ? true : undefined}
                        />
                        <span>{service.title}</span>
                      </label>
                    ))}
                  </div>
                  <FieldError name="service" error={errors.service} />
                </fieldset>
              </Step>

              <Step
                n={2}
                done={done[1]}
                hint="Both are optional. A rough idea is enough for now."
              >
                <div className="fgrid">
                  <TextField
                    name="preferred_date"
                    label="Preferred date"
                    type="date"
                    min={todayInAccra()}
                    defaultValue={values?.preferred_date}
                    error={errors.preferred_date}
                  />
                  <TextField
                    name="location"
                    label="Location"
                    placeholder="Town or venue, like East Legon, Accra"
                    maxLength={200}
                    defaultValue={values?.location}
                    error={errors.location}
                  />
                </div>
              </Step>

              <Step
                n={3}
                single
                done={done[2]}
                hint="A rough range helps us plan the right crew."
              >
                <PillChoice
                  name="budget"
                  legend="Budget"
                  required
                  options={options.budget_ranges.map((b) => ({
                    value: String(b.id),
                    label: b.label,
                  }))}
                  defaultValue={values?.budget}
                  error={errors.budget}
                />
              </Step>

              <Step
                n={4}
                single
                done={done[3]}
                hint="What it is, who it is for, and anything we should know."
              >
                <TextArea
                  name="description"
                  label="About the project"
                  placeholder="A two-day product launch in Accra, with a live stream for our partners abroad…"
                  defaultValue={values?.description}
                  error={errors.description}
                />
              </Step>

              <Step
                n={5}
                done={done[4]}
                hint="We reply by email, or on WhatsApp if you leave a number."
              >
                <div className="fgrid">
                  <TextField
                    name="name"
                    label="Your name"
                    autoComplete="name"
                    required
                    defaultValue={values?.name}
                    error={errors.name}
                    maxLength={120}
                  />
                  <TextField
                    name="email"
                    label="Email address"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    required
                    defaultValue={values?.email}
                    error={errors.email}
                  />
                  <TextField
                    name="phone"
                    label="Phone or WhatsApp"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    placeholder="0241234567"
                    defaultValue={values?.phone}
                    error={errors.phone}
                  />
                </div>
              </Step>

              <div className="book-submit">
                <Consent
                  error={errors.consent}
                  defaultChecked={values?.consent}
                >
                  You can contact me about this enquiry by email, phone or
                  WhatsApp.
                </Consent>
                <Honeypot />
                <button
                  type="submit"
                  className="btn btn-lg btn-lime"
                  disabled={busy}
                >
                  {busy ? "Sending…" : "Send my brief"}
                </button>
              </div>
            </Form>
          )}

          <aside className="book-aside" aria-labelledby="next-heading">
            {sent ? null : <Progress done={done} />}
            <h2 id="next-heading" className="book-aside-title">
              What happens next
            </h2>
            <ol className="book-steps">
              {NEXT.map((step, i) => (
                <li key={i}>
                  <span className="book-steps-n">{i + 1}</span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
            <h2 className="book-aside-title">Good to know</h2>
            <ul className="book-notes">
              {NOTES.map(([title, text]) => (
                <li key={title}>
                  <strong className="font-medium">{title}</strong>{" "}
                  <span className="text-fg-2">{text}</span>
                </li>
              ))}
            </ul>
            <p className="text-sm text-fg-2">
              Rather talk first?{" "}
              <SmartLink
                to="/contact"
                className="font-medium text-fg underline underline-offset-4"
              >
                Contact us
              </SmartLink>
            </p>
          </aside>
        </div>
      </section>
    </>
  );
}
