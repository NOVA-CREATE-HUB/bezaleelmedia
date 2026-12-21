import { Form, useNavigation, useSearchParams } from "react-router";

import type { Route } from "./+types/book";
import { getViewer } from "~/lib/auth/session.server";
import { SmartLink } from "~/components/layout/SmartLink";
import {
  Consent,
  FormAlert,
  Honeypot,
  PillChoice,
  SelectField,
  SentPanel,
  TextArea,
  TextField,
} from "~/components/forms/Fields";
import { readEnquiry, todayInAccra, type EnquiryValues } from "~/components/forms/enquiry";
import { PageHero } from "~/components/page/PageHero";
import { Ticks } from "~/components/page/Split";
import { apiGet } from "~/lib/api/client.server";
import { sendEnquiry } from "~/lib/api/enquiries.server";
import { enquiryOptionsSchema } from "~/lib/api/schemas";
import { siteFromMatches } from "~/lib/root-data";
import { buildMeta } from "~/lib/seo";

export const handle = { navTone: "dark" };

export async function loader() {
  return { options: await apiGet("/enquiries/options/", enquiryOptionsSchema) };
}

type ActionData =
  | { ok: true; reference: string; name: string; email: string; signedIn: boolean }
  | { ok: false; values: EnquiryValues; fieldErrors: Record<string, string>; formError: string };

export async function action({ request }: Route.ActionArgs): Promise<ActionData> {
  const { values, body } = readEnquiry(await request.formData(), "booking");
  const result = await sendEnquiry(request, body);
  if (result.ok) {
    // Guests are invited to make an account to follow the booking; signed-in clients already can.
    const signedIn = (await getViewer(request)) !== null;
    return { ok: true, reference: result.reference, name: values.name, email: values.email, signedIn };
  }
  return {
    ok: false,
    values,
    fieldErrors: result.fieldErrors,
    formError: result.formError ?? "Please check the highlighted fields.",
  };
}

export function meta({ matches }: Route.MetaArgs) {
  return buildMeta({ site: siteFromMatches(matches), fallbackTitle: "Book a project" });
}

const NEXT = [
  "We read every brief ourselves, usually the same day.",
  "Within one working day you get questions, a plan and a quote in cedis.",
  "A short call to settle dates, crew and locations.",
  "A deposit confirms the booking, and your shoot date is held.",
];

export default function Book({ loaderData, actionData }: Route.ComponentProps) {
  const { options } = loaderData;
  const [params] = useSearchParams();
  const navigation = useNavigation();
  const busy = navigation.state === "submitting";
  const failed = actionData && !actionData.ok ? actionData : null;
  const values = failed?.values;
  const errors = failed?.fieldErrors ?? {};
  const wanted = params.get("service") ?? "";
  const preselected = values?.service ?? (options.services.some((s) => s.slug === wanted) ? wanted : "");

  return (
    <>
      <PageHero
        eyebrow="Start a project"
        title="Book a project"
        sub={options.booking_intro || "Tell us what you are planning. We reply within one working day."}
        over={
          <div className="book-grid">
            <div className="fcard">
              {actionData?.ok ? (
                <SentPanel reference={actionData.reference} title={`Thank you${actionData.name ? `, ${actionData.name.split(" ")[0]}` : ""}. Your brief is with us.`}>
                  <p className="text-fg-2">
                    We have emailed you a copy. Keep the reference handy: it is how we find your booking if you call or message us.
                  </p>
                  {actionData.signedIn ? (
                    <p className="text-fg-2">
                      You can follow it, message us and answer quotes from{" "}
                      <SmartLink to="/account" className="font-medium text-fg underline underline-offset-4">
                        your account
                      </SmartLink>
                      .
                    </p>
                  ) : (
                    <p className="text-fg-2">
                      Want to follow it as it moves, message the team and answer quotes online?{" "}
                      <SmartLink
                        to={`/signup?email=${encodeURIComponent(actionData.email)}`}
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
              ) : (
                <Form method="post" className="grid gap-6" noValidate aria-labelledby="book-form-heading">
                  <div className="grid gap-1.5">
                    <h2 id="book-form-heading" className="text-[clamp(22px,2vw,28px)] font-medium tracking-tight">
                      Tell us about it
                    </h2>
                    <p className="text-fg-2">It takes about two minutes. Fields marked optional can wait for the call.</p>
                  </div>

                  <FormAlert message={failed?.formError} trigger={actionData} />

                  <div className="fgrid">
                    <TextField name="name" label="Your name" autoComplete="name" required defaultValue={values?.name} error={errors.name} maxLength={120} />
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
                      hint="A Ghana number, like 0241234567."
                      defaultValue={values?.phone}
                      error={errors.phone}
                    />
                    <SelectField
                      name="service"
                      label="Service"
                      hint="The closest fit is fine."
                      placeholder="Choose a service"
                      required
                      options={options.services.map((s) => ({ value: s.slug, label: s.title }))}
                      defaultValue={preselected}
                      error={errors.service}
                    />
                    <TextField
                      name="preferred_date"
                      label="Preferred date"
                      type="date"
                      min={todayInAccra()}
                      hint="The shoot or event day, if you know it."
                      defaultValue={values?.preferred_date}
                      error={errors.preferred_date}
                    />
                    <TextField
                      name="location"
                      label="Location"
                      hint="Town or venue."
                      placeholder="East Legon, Accra"
                      maxLength={200}
                      defaultValue={values?.location}
                      error={errors.location}
                    />
                  </div>

                  <PillChoice
                    name="budget"
                    legend="Budget"
                    hint="A rough range helps us plan the right crew."
                    required
                    options={options.budget_ranges.map((b) => ({ value: String(b.id), label: b.label }))}
                    defaultValue={values?.budget}
                    error={errors.budget}
                  />

                  <TextArea
                    name="description"
                    label="About the project"
                    hint="What it is, who it is for, and anything we should know."
                    placeholder="A two-day product launch in Accra, with a live stream for our partners abroad…"
                    defaultValue={values?.description}
                    error={errors.description}
                  />

                  <Consent error={errors.consent} defaultChecked={values?.consent}>
                    You can contact me about this enquiry by email, phone or WhatsApp.
                  </Consent>
                  <Honeypot />

                  <button type="submit" className="btn btn-lg btn-ink w-full sm:w-auto sm:justify-self-start" disabled={busy}>
                    {busy ? "Sending…" : "Send my brief"}
                  </button>
                </Form>
              )}
            </div>

            <aside className="book-next" aria-labelledby="next-heading">
              <p className="eb !text-d-fg-2">What happens next</p>
              <h2 id="next-heading" className="h3">
                A plan and a quote within a day.
              </h2>
              <ol className="book-steps">
                {NEXT.map((step, i) => (
                  <li key={i}>
                    <span className="font-mono text-[13px] text-lime">{String(i + 1).padStart(2, "0")}</span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
              <p className="text-sm text-d-fg-2">
                Rather talk first?{" "}
                <SmartLink to="/contact" className="font-medium text-white underline underline-offset-4">
                  Contact us
                </SmartLink>
              </p>
            </aside>
          </div>
        }
      />

      <section className="w mt-(--gap) grid gap-10 lg:grid-cols-2" aria-labelledby="book-faq-heading">
        <div className="grid content-start gap-[clamp(12px,1.4vw,20px)]">
          <p className="eb">Good to know</p>
          <h2 id="book-faq-heading" className="h2 max-w-[14ch]">
            Before you send it.
          </h2>
        </div>
        <Ticks
          items={[
            <span key="1">
              <strong className="font-medium">We travel.</strong> <span className="text-fg-2">Anywhere in Ghana, and across West Africa by arrangement.</span>
            </span>,
            <span key="2">
              <strong className="font-medium">Short notice is fine.</strong> <span className="text-fg-2">Tell us the date and we will say honestly if we can do it well.</span>
            </span>,
            <span key="3">
              <strong className="font-medium">Quotes are in cedis.</strong> <span className="text-fg-2">Itemised, with no extra charges added after you agree.</span>
            </span>,
            <span key="4">
              <strong className="font-medium">Your details stay with us.</strong> <span className="text-fg-2">We use them only to reply about this enquiry.</span>
            </span>,
          ]}
        />
      </section>
    </>
  );
}
