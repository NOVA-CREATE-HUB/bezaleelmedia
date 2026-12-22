import type { Route } from "./+types/privacy";
import { Blocks } from "~/components/page/Blocks";
import { PageHero } from "~/components/page/PageHero";
import { openCookieSettings } from "~/lib/analytics/consent";
import { apiGet } from "~/lib/api/client.server";
import { cmsPageSchema } from "~/lib/api/schemas";
import { buildMeta } from "~/lib/seo";

export const handle = { navTone: "dark" };

/** The privacy notice, written and kept up to date in the dashboard (Pages → /privacy/). */
export async function loader() {
  return { page: await apiGet("/pages/?path=/privacy/", cmsPageSchema) };
}

export function meta({ loaderData, matches, location }: Route.MetaArgs) {
  const page = loaderData?.page;
  return buildMeta(
    { matches, location },
    {
      seo: page?.seo,
      fallbackTitle: page?.title ?? "Privacy",
      fallbackDescription:
        page?.intro ||
        "How Bezaleel Media Production handles your details, cookies and analytics.",
      crumbs: [{ name: page?.title ?? "Privacy", path: "/privacy" }],
    },
  );
}

export default function Privacy({ loaderData }: Route.ComponentProps) {
  const { page } = loaderData;
  return (
    <>
      <PageHero eyebrow="Privacy" title={page.title} sub={page.intro} />

      <section className="w mt-(--gap)" aria-label="Privacy notice">
        <Blocks blocks={page.body} />
      </section>

      <section
        className="w mt-(--gap)"
        aria-labelledby="privacy-choice-heading"
      >
        <div className="privacy-choice">
          <div className="grid gap-2">
            <p className="eb privacy-choice-eyebrow">Your analytics choice</p>
            <h2 id="privacy-choice-heading" className="h3 max-w-[22ch]">
              Change what we record about your visits.
            </h2>
          </div>
          <button
            type="button"
            className="btn btn-lg btn-lime justify-self-start"
            onClick={openCookieSettings}
          >
            Cookie settings
          </button>
        </div>
      </section>
    </>
  );
}
