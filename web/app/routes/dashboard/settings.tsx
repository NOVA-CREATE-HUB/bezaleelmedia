import { data, Form, useNavigation } from "react-router";

import type { Route } from "./+types/settings";
import { DashboardError } from "~/components/dashboard/DashboardError";
import { Card, ChoiceField, FormStatus, PageHead, TextArea, TextField } from "~/components/dashboard/site/fields";
import { requireStaff } from "~/lib/auth/session.server";
import { when } from "~/lib/dashboard/format";
import type { FormErrors } from "~/lib/dashboard/site";
import {
  allowOnly,
  getSettings,
  imageChoices,
  save,
  SETTINGS_IMAGES,
  SETTINGS_TEXT,
  settingsSchema,
} from "~/lib/dashboard/site.server";

/*
 * /dashboard/settings: the details every page uses (dashboard-api.md §6).
 * Administrators only (core.manage_settings); anyone else goes back to
 * their overview. One form, saved with PATCH settings/.
 */

export async function loader({ request }: Route.LoaderArgs) {
  const staff = await requireStaff(request);
  allowOnly(staff, (p) => p.can_manage_settings);
  const [settings, images] = await Promise.all([getSettings(staff), imageChoices(staff)]);
  return data({ settings, images, updated: settings.updated_at ? when(settings.updated_at) : "" }, { headers: staff.headers });
}

type Result = { ok: boolean; errors?: FormErrors; at: number };

export async function action({ request }: Route.ActionArgs) {
  const staff = await requireStaff(request);
  allowOnly(staff, (p) => p.can_manage_settings);
  const form = await request.formData();
  const body: Record<string, string | number | null> = {};
  for (const key of SETTINGS_TEXT) body[key] = String(form.get(key) ?? "").trim();
  for (const key of SETTINGS_IMAGES) {
    const value = String(form.get(key) ?? "");
    body[key] = value ? Number(value) : null;
  }
  const result = await save(staff, "PATCH", "/dashboard/settings/", body, settingsSchema);
  return data<Result>(
    result.ok ? { ok: true, at: Date.now() } : { ok: false, errors: result.errors, at: Date.now() },
    { headers: staff.headers },
  );
}

export function meta() {
  return [{ title: "Settings | Bezaleel Studio" }, { name: "robots", content: "noindex" }];
}

export default function SettingsPage({ loaderData, actionData }: Route.ComponentProps) {
  const { settings: s, images, updated } = loaderData;
  const saving = useNavigation().state === "submitting";
  const e = actionData?.errors ?? {};
  const noImages = "Images couldn't load just now, so the current choice is kept. Refresh to try again.";

  return (
    <div className="grid gap-[clamp(20px,2.4vw,32px)]">
      <PageHead
        eyebrow="Site"
        title="Settings"
        intro="The studio's details, links and the words search engines show. Changes go live on the website as soon as you save."
      />

      <Form method="post" className="grid gap-[clamp(20px,2.4vw,32px)]" key={s.updated_at}>
        <FormStatus done={Boolean(actionData?.ok)} errors={actionData?.errors} stamp={actionData?.at} doneText="Settings saved. The website shows them now." />

        <div className="dash-grid">
          <Card id="studio" title="The studio" intro="Shown in the header, the footer and on the booking page.">
            <TextField name="site_name" label="Studio name" defaultValue={s.site_name} maxLength={120} error={e.site_name} required />
            <TextField name="tagline" label="Tagline" defaultValue={s.tagline} maxLength={200} error={e.tagline} />
            <TextArea
              name="booking_intro"
              label="Booking page introduction"
              hint="The few lines above the Book a Project form."
              defaultValue={s.booking_intro}
              error={e.booking_intro}
            />
          </Card>

          <Card id="contact" title="Contact details" intro="How clients reach the studio. Leave a box empty to hide it.">
            <TextField name="contact_email" label="Email" type="email" defaultValue={s.contact_email} error={e.contact_email} />
            <TextField name="contact_phone" label="Phone" type="tel" defaultValue={s.contact_phone} maxLength={30} error={e.contact_phone} />
            <TextField
              name="whatsapp_number"
              label="WhatsApp number"
              type="tel"
              hint="With the country code, for example +233 24 123 4567."
              defaultValue={s.whatsapp_number}
              maxLength={30}
              error={e.whatsapp_number}
            />
            <TextField name="address" label="Address" defaultValue={s.address} maxLength={300} error={e.address} />
            <TextField name="map_url" label="Map link" type="url" hint="A Google Maps link to the studio." defaultValue={s.map_url} error={e.map_url} />
            <TextField
              name="enquiry_notification_emails"
              label="Who gets new enquiry emails"
              hint="Staff email addresses, separated by commas."
              defaultValue={s.enquiry_notification_emails}
              maxLength={500}
              error={e.enquiry_notification_emails}
            />
          </Card>

          <Card id="social" title="Social links" intro="Full web addresses, starting with https://. Empty ones are hidden.">
            <TextField name="instagram_url" label="Instagram" type="url" defaultValue={s.instagram_url} error={e.instagram_url} />
            <TextField name="youtube_url" label="YouTube" type="url" defaultValue={s.youtube_url} error={e.youtube_url} />
            <TextField name="facebook_url" label="Facebook" type="url" defaultValue={s.facebook_url} error={e.facebook_url} />
            <TextField name="tiktok_url" label="TikTok" type="url" defaultValue={s.tiktok_url} error={e.tiktok_url} />
            <TextField name="x_url" label="X (Twitter)" type="url" defaultValue={s.x_url} error={e.x_url} />
            <TextField name="linkedin_url" label="LinkedIn" type="url" defaultValue={s.linkedin_url} error={e.linkedin_url} />
            <TextField name="vimeo_url" label="Vimeo" type="url" defaultValue={s.vimeo_url} error={e.vimeo_url} />
          </Card>

          <Card id="brand" title="Logo and icon" intro="Choose from the media library. Upload new images there first.">
            <ChoiceField name="logo" label="Logo on light backgrounds" defaultValue={s.logo} choices={images} none="The built-in logo" unavailable={noImages} error={e.logo} />
            <ChoiceField name="logo_dark" label="Logo on dark backgrounds" defaultValue={s.logo_dark} choices={images} none="The built-in logo" unavailable={noImages} error={e.logo_dark} />
            <ChoiceField name="favicon" label="Browser tab icon" hint="A small square image." defaultValue={s.favicon} choices={images} none="The built-in icon" unavailable={noImages} error={e.favicon} />
          </Card>

          <Card id="seo" title="Search and sharing" intro="Used on any page that doesn't have its own.">
            <TextField
              name="default_seo_title"
              label="Title in search results"
              defaultValue={s.default_seo_title}
              maxLength={70} count
              error={e.default_seo_title}
            />
            <TextArea
              name="default_seo_description"
              label="Description in search results"
              defaultValue={s.default_seo_description}
              maxLength={160} count
              rows={3}
              error={e.default_seo_description}
            />
            <ChoiceField
              name="default_share_image"
              label="Picture when a link is shared"
              hint="Shown on WhatsApp, Facebook and X when someone shares the site."
              defaultValue={s.default_share_image}
              choices={images}
              none="No picture"
              unavailable={noImages}
              error={e.default_share_image}
            />
          </Card>
        </div>

        <div className="site-savebar">
          <button type="submit" className="btn btn-lg btn-ink" disabled={saving}>
            {saving ? "Saving…" : "Save settings"}
          </button>
          {updated ? <span className="text-sm text-fg-2">Last changed {updated}</span> : null}
        </div>
      </Form>
    </div>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return <DashboardError error={error} />;
}
