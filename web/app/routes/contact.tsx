import { Form, useNavigation, useRouteLoaderData } from "react-router";

import type { Route } from "./+types/contact";
import { SmartLink } from "~/components/layout/SmartLink";
import {
  Consent,
  FormAlert,
  Honeypot,
  SentPanel,
  TextArea,
  TextField,
} from "~/components/forms/Fields";
import { readEnquiry, type EnquiryValues } from "~/components/forms/enquiry";
import { PageHero } from "~/components/page/PageHero";
import { sendEnquiry } from "~/lib/api/enquiries.server";
import { SOCIAL_PLATFORMS, type Site } from "~/lib/api/schemas";
import { BOOKING_CTA } from "~/lib/nav";
import { buildMeta } from "~/lib/seo";

export const handle = { navTone: "dark" };

type ActionData =
  | { ok: true; reference: string }
  | {
      ok: false;
      values: EnquiryValues;
      fieldErrors: Record<string, string>;
      formError: string;
    };

export async function action({
  request,
}: Route.ActionArgs): Promise<ActionData> {
  const { values, body } = readEnquiry(await request.formData(), "contact");
  const result = await sendEnquiry(request, body);
  if (result.ok) return { ok: true, reference: result.reference };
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
      fallbackTitle: "Contact us",
      fallbackDescription:
        "Call, WhatsApp or email Bezaleel Media Production in Accra. A producer replies within one working day.",
      crumbs: [{ name: "Contact", path: "/contact" }],
    },
  );
}

const SOCIAL_LABELS: Record<(typeof SOCIAL_PLATFORMS)[number], string> = {
  instagram: "Instagram",
  youtube: "YouTube",
  facebook: "Facebook",
  x: "X",
  tiktok: "TikTok",
  linkedin: "LinkedIn",
  vimeo: "Vimeo",
};

/** wa.me wants the number in international form, digits only. */
function whatsappLink(number: string): string {
  let digits = number.replace(/\D/g, "");
  if (digits.startsWith("0")) digits = `233${digits.slice(1)}`;
  return `https://wa.me/${digits}`;
}

export default function Contact({ actionData }: Route.ComponentProps) {
  const root = useRouteLoaderData("root") as { site: Site | null } | undefined;
  const site = root?.site ?? null;
  const navigation = useNavigation();
  const busy = navigation.state === "submitting";
  const failed = actionData && !actionData.ok ? actionData : null;
  const values = failed?.values;
  const errors = failed?.fieldErrors ?? {};
  const contact = site?.contact;
  const socials = SOCIAL_PLATFORMS.flatMap((p) =>
    site?.social[p] ? [{ label: SOCIAL_LABELS[p], href: site.social[p]! }] : [],
  );

  const rows = [
    contact?.email
      ? {
          label: "Email",
          value: contact.email,
          href: `mailto:${contact.email}`,
        }
      : null,
    contact?.phone
      ? {
          label: "Phone",
          value: contact.phone,
          href: `tel:${contact.phone.replace(/[^\d+]/g, "")}`,
        }
      : null,
    contact?.whatsapp
      ? {
          label: "WhatsApp",
          value: contact.whatsapp,
          href: whatsappLink(contact.whatsapp),
        }
      : null,
    contact?.address
      ? {
          label: "Studio",
          value: contact.address,
          href: contact.map_url ?? null,
        }
      : null,
  ].filter(
    (r): r is { label: string; value: string; href: string | null } =>
      r !== null,
  );

  return (
    <PageHero
      eyebrow="Contact"
      title="Contact us"
      sub="A question, an idea or a date you want to hold. Write to us and a producer will reply within one working day."
      over={
        <div className="contact-grid">
          <section className="contact-card" aria-labelledby="reach-heading">
            <div className="grid gap-1.5">
              <h2
                id="reach-heading"
                className="text-[clamp(22px,2vw,28px)] font-medium tracking-tight"
              >
                Reach us directly
              </h2>
              <p className="text-fg-2">
                Weekdays 9:00 to 18:00, Accra time. Shoot days, any day.
              </p>
            </div>
            {rows.length ? (
              <dl className="contact-rows">
                {rows.map((row) => (
                  <div key={row.label}>
                    <dt className="eb">{row.label}</dt>
                    <dd>
                      {row.href ? (
                        <a
                          href={row.href}
                          className="contact-link"
                          {...(row.href.startsWith("http")
                            ? { target: "_blank", rel: "noopener noreferrer" }
                            : {})}
                        >
                          {row.value}
                        </a>
                      ) : (
                        row.value
                      )}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : null}
            {socials.length ? (
              <div className="grid gap-3">
                <p className="eb">Follow the work</p>
                <ul className="flex flex-wrap gap-2">
                  {socials.map((s) => (
                    <li key={s.label}>
                      <a
                        href={s.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-soft h-9! px-4!"
                      >
                        {s.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            <div className="contact-book">
              <p className="font-medium">Planning a shoot or an event?</p>
              <p className="text-sm text-d-fg-2">
                The booking form asks the right questions, so the quote comes
                back faster.
              </p>
              <SmartLink
                to={BOOKING_CTA.href}
                className="btn btn-lime mt-2 justify-self-start"
              >
                {BOOKING_CTA.label}
              </SmartLink>
            </div>
          </section>

          <section className="fcard" aria-labelledby="message-heading">
            {actionData?.ok ? (
              <SentPanel
                reference={actionData.reference}
                title="Message sent. We will be in touch."
              >
                <p className="text-fg-2">
                  A producer will reply by email within one working day.
                </p>
              </SentPanel>
            ) : (
              <Form
                method="post"
                className="grid gap-5"
                noValidate
                aria-labelledby="message-heading"
              >
                <div className="grid gap-1.5">
                  <h2
                    id="message-heading"
                    className="text-[clamp(22px,2vw,28px)] font-medium tracking-tight"
                  >
                    Send a message
                  </h2>
                  <p className="text-fg-2">
                    For anything that isn't a booking yet.
                  </p>
                </div>
                <FormAlert message={failed?.formError} trigger={actionData} />
                <TextField
                  name="name"
                  label="Your name"
                  autoComplete="name"
                  required
                  maxLength={120}
                  defaultValue={values?.name}
                  error={errors.name}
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
                  label="Phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  hint="A Ghana number, like 0241234567."
                  defaultValue={values?.phone}
                  error={errors.phone}
                />
                <TextArea
                  name="description"
                  label="Message"
                  hint="At least 20 characters."
                  defaultValue={values?.description}
                  error={errors.description}
                />
                <Consent
                  error={errors.consent}
                  defaultChecked={values?.consent}
                >
                  You can reply to me about this message.
                </Consent>
                <Honeypot />
                <button
                  type="submit"
                  className="btn btn-lg btn-ink w-full"
                  disabled={busy}
                >
                  {busy ? "Sending…" : "Send message"}
                </button>
              </Form>
            )}
          </section>
        </div>
      }
    />
  );
}
