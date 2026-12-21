import { data, Form, Link, useNavigation } from "react-router";

import type { Route } from "./+types/home-editor";
import { DashboardError } from "~/components/dashboard/DashboardError";
import { Card, ChoiceField, FormStatus, PageHead, TextArea, TextField } from "~/components/dashboard/site/fields";
import { requireStaff } from "~/lib/auth/session.server";
import { when } from "~/lib/dashboard/format";
import { localPreviewPath, type FormErrors } from "~/lib/dashboard/site";
import {
  allowOnly,
  getHome,
  HOME_TEXT,
  homeSchema,
  imageChoices,
  previewLinkSchema,
  save,
  videoChoices,
} from "~/lib/dashboard/site.server";

/*
 * /dashboard/home: the homepage's words and hero (dashboard-api.md §6).
 * Publishers and Administrators only (can_edit_home). The homepage is one
 * page, not a draft, so saving puts it live straight away; Preview shows the
 * saved version through a signed link. Featured work is chosen on each
 * project, service and testimonial (is_featured), not here.
 */

export async function loader({ request }: Route.LoaderArgs) {
  const staff = await requireStaff(request);
  allowOnly(staff, (p) => p.can_edit_home);
  const [home, images, videos] = await Promise.all([getHome(staff), imageChoices(staff), videoChoices(staff)]);
  return data(
    { home, images, videos, updated: home.updated_at ? when(home.updated_at) : "" },
    { headers: staff.headers },
  );
}

type Result = { intent: "save" | "preview"; ok: boolean; errors?: FormErrors; preview?: string; at: number };

const idOrNull = (value: FormDataEntryValue | null) => (String(value ?? "") ? Number(value) : null);

export async function action({ request }: Route.ActionArgs) {
  const staff = await requireStaff(request);
  allowOnly(staff, (p) => p.can_edit_home);
  const form = await request.formData();
  const at = Date.now();

  if (form.get("intent") === "preview") {
    const result = await save(staff, "POST", "/dashboard/home/preview-link/", undefined, previewLinkSchema);
    return data<Result>(
      result.ok
        ? { intent: "preview", ok: true, preview: localPreviewPath(result.body.url), at }
        : { intent: "preview", ok: false, errors: result.errors, at },
      { headers: staff.headers },
    );
  }

  const body: Record<string, unknown> = {};
  for (const key of HOME_TEXT) body[key] = String(form.get(key) ?? "").trim();
  body.hero_poster = idOrNull(form.get("hero_poster"));
  body.hero_video = idOrNull(form.get("hero_video"));
  body.seo = {
    title: String(form.get("seo_title") ?? "").trim(),
    description: String(form.get("seo_description") ?? "").trim(),
    share_image: idOrNull(form.get("seo_share_image")),
  };
  const result = await save(staff, "PATCH", "/dashboard/home/", body, homeSchema);
  return data<Result>(
    result.ok ? { intent: "save", ok: true, at } : { intent: "save", ok: false, errors: result.errors, at },
    { headers: staff.headers },
  );
}

export function meta() {
  return [{ title: "Homepage | Bezaleel Studio" }, { name: "robots", content: "noindex" }];
}

export default function HomeEditor({ loaderData, actionData }: Route.ComponentProps) {
  const { home: h, images, videos, updated } = loaderData;
  const navigation = useNavigation();
  const busy = navigation.state === "submitting" ? String(navigation.formData?.get("intent") ?? "save") : null;
  const saveReply = actionData?.intent === "save" ? actionData : undefined;
  const previewReply = actionData?.intent === "preview" ? actionData : undefined;
  const e: FormErrors = saveReply?.errors ?? {};
  const seoError = e.seo;
  const noImages = "Images couldn't load just now, so the current choice is kept.";

  return (
    <div className="grid gap-[clamp(20px,2.4vw,32px)]">
      <PageHead
        eyebrow="Site"
        title="Homepage"
        intro="The words and picture visitors see first. Saving puts your changes live on the website straight away."
      >
        <div className="flex flex-wrap items-center gap-3">
          <Form method="post">
            <input type="hidden" name="intent" value="preview" />
            <button type="submit" className="btn btn-ghost" disabled={busy !== null}>
              {busy === "preview" ? "Making a preview…" : "Preview the saved homepage"}
            </button>
          </Form>
          {updated ? (
            <span className="text-sm text-fg-2">
              Last changed {updated}
              {h.updated_by_name ? ` by ${h.updated_by_name}` : ""}
            </span>
          ) : null}
        </div>
        {previewReply?.ok && previewReply.preview ? (
          <p role="status" className="dash-success">
            Your preview is ready.{" "}
            <a href={previewReply.preview} target="_blank" rel="noopener" className="underline underline-offset-4">
              Open the preview<span className="sr-only"> (opens in a new tab)</span>
            </a>
            . The link works for one hour.
          </p>
        ) : null}
        {previewReply && !previewReply.ok ? (
          <p role="alert" className="auth-error">
            {previewReply.errors?.form ?? "The preview couldn't be made. Please try again."}
          </p>
        ) : null}
      </PageHead>

      <Form method="post" className="grid gap-[clamp(20px,2.4vw,32px)]" key={h.updated_at}>
        <input type="hidden" name="intent" value="save" />
        <FormStatus done={Boolean(saveReply?.ok)} errors={saveReply?.errors} stamp={saveReply?.at} doneText="Homepage saved. It's live on the website now." />

        <div className="dash-grid">
          <Card id="hero" title="The opening" intro="The large heading at the top of the homepage and its buttons.">
            <TextField name="hero_heading" label="Heading" defaultValue={h.hero_heading} maxLength={160} count error={e.hero_heading} required />
            <TextArea name="hero_subheading" label="Line under the heading" defaultValue={h.hero_subheading} maxLength={300} count rows={3} error={e.hero_subheading} />
            <div className="site-pair">
              <TextField name="hero_cta_label" label="Main button text" defaultValue={h.hero_cta_label} maxLength={40} error={e.hero_cta_label} />
              <TextField
                name="hero_cta_url"
                label="Main button goes to"
                hint="A page on this site, like /book."
                defaultValue={h.hero_cta_url}
                maxLength={300}
                error={e.hero_cta_url}
              />
            </div>
            <div className="site-pair">
              <TextField
                name="hero_secondary_cta_label"
                label="Second button text"
                defaultValue={h.hero_secondary_cta_label}
                maxLength={40}
                error={e.hero_secondary_cta_label}
              />
              <TextField
                name="hero_secondary_cta_url"
                label="Second button goes to"
                defaultValue={h.hero_secondary_cta_url}
                maxLength={300}
                error={e.hero_secondary_cta_url}
              />
            </div>
            <ChoiceField
              name="hero_video"
              label="Background video"
              defaultValue={h.hero_video}
              choices={videos}
              none="No video"
              unavailable="Videos couldn't load just now, so the current choice is kept."
              error={e.hero_video}
            />
            <ChoiceField
              name="hero_poster"
              label="Picture before the video plays"
              defaultValue={h.hero_poster}
              choices={images}
              none="No picture"
              unavailable={noImages}
              error={e.hero_poster}
            />
          </Card>

          <Card id="sections" title="Section headings" intro="The titles over each part of the homepage. Leave one empty to use the standard wording.">
            <TextField name="services_heading" label="Services heading" defaultValue={h.services_heading} maxLength={120} error={e.services_heading} />
            <TextArea name="services_intro" label="Services introduction" defaultValue={h.services_intro} maxLength={500} rows={3} error={e.services_intro} />
            <TextField name="work_heading" label="Featured work heading" defaultValue={h.work_heading} maxLength={120} error={e.work_heading} />
            <TextArea name="work_intro" label="Featured work introduction" defaultValue={h.work_intro} maxLength={500} rows={3} error={e.work_intro} />
            <TextField name="clients_heading" label="Clients heading" defaultValue={h.clients_heading} maxLength={120} error={e.clients_heading} />
            <TextField name="testimonials_heading" label="Testimonials heading" defaultValue={h.testimonials_heading} maxLength={120} error={e.testimonials_heading} />
            <TextField name="journal_heading" label="Journal heading" defaultValue={h.journal_heading} maxLength={120} error={e.journal_heading} />
          </Card>

          <Card id="closing" title="The closing invitation" intro="The call to book at the bottom of the homepage.">
            <TextField name="booking_cta_heading" label="Closing heading" defaultValue={h.booking_cta_heading} maxLength={120} error={e.booking_cta_heading} />
            <TextArea name="booking_cta_text" label="Closing text" defaultValue={h.booking_cta_text} maxLength={500} rows={3} error={e.booking_cta_text} />
          </Card>

          <Card id="featured" title="Featured work" intro="Which projects, services and testimonials appear on the homepage.">
            <p className="text-sm">
              Open a project, service or testimonial and mark it as featured. Featured items show in their saved order.
            </p>
            <p className="flex flex-wrap gap-3">
              <Link to="/dashboard/content/projects" className="btn btn-ghost">
                Projects
              </Link>
              <Link to="/dashboard/content/services" className="btn btn-ghost">
                Services
              </Link>
              <Link to="/dashboard/content/testimonials" className="btn btn-ghost">
                Testimonials
              </Link>
            </p>
          </Card>

          <Card id="home-seo" title="Search and sharing" intro="Leave empty to use the site's standard title and description.">
            {seoError ? <p className="field-error">{seoError}</p> : null}
            <TextField name="seo_title" label="Title in search results" defaultValue={h.seo.title} maxLength={70} count />
            <TextArea name="seo_description" label="Description in search results" defaultValue={h.seo.description} maxLength={160} count rows={3} />
            <ChoiceField
              name="seo_share_image"
              label="Picture when a link is shared"
              defaultValue={h.seo.share_image}
              choices={images}
              none="The site's standard picture"
              unavailable={noImages}
            />
          </Card>
        </div>

        <div className="site-savebar">
          <button type="submit" className="btn btn-lg btn-ink" disabled={busy !== null}>
            {busy === "save" ? "Saving…" : "Save and put live"}
          </button>
          <span className="text-sm text-fg-2">Visitors see the change as soon as you save.</span>
        </div>
      </Form>
    </div>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return <DashboardError error={error} />;
}
