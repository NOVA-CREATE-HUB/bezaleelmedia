import { Logo } from "~/components/layout/Logo";
import { SmartLink } from "~/components/layout/SmartLink";
import { openCookieSettings } from "~/lib/analytics/consent";
import { SOCIAL_PLATFORMS, type Site } from "~/lib/api/schemas";
import { footerNav } from "~/lib/nav";

const SOCIAL_LABELS: Record<(typeof SOCIAL_PLATFORMS)[number], string> = {
  instagram: "Instagram",
  youtube: "YouTube",
  facebook: "Facebook",
  x: "X",
  tiktok: "TikTok",
  linkedin: "LinkedIn",
  vimeo: "Vimeo",
};

/** Sits on the grey floor under the white sheet. */
export function SiteFooter({ site }: { site: Site | null }) {
  const year = new Date().getFullYear();
  const name = site?.site_name ?? "Bezaleel Media Production";
  const nav = footerNav(site);
  const socials = SOCIAL_PLATFORMS.flatMap((p) => {
    const href = site?.social[p];
    return href ? [{ label: SOCIAL_LABELS[p], href }] : [];
  });

  return (
    <footer className="w pt-[clamp(56px,7vw,96px)] pb-10">
      <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr]">
        <div className="flex flex-col gap-3">
          <p>
            <Logo className="h-[60px]" />
            <span className="sr-only">
              {site?.site_name ?? "Bezaleel Media Production"}
            </span>
          </p>
          {site?.tagline ? (
            <p className="max-w-sm text-fg-2">{site.tagline}</p>
          ) : null}
        </div>

        {nav.length ? (
          <nav aria-label="Footer">
            <h2 className="eb mb-4">Explore</h2>
            <ul className="flex flex-col gap-2 font-medium">
              {nav.map((item) => (
                <li key={item.href}>
                  <SmartLink
                    to={item.href}
                    newTab={item.open_in_new_tab}
                    className="hover:text-fg-2"
                  >
                    {item.label}
                  </SmartLink>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}

        <div>
          <h2 className="eb mb-4">Contact</h2>
          <ul className="flex flex-col gap-2 font-medium">
            {site?.contact.email ? (
              <li>
                <a
                  href={`mailto:${site.contact.email}`}
                  className="break-all hover:text-fg-2"
                >
                  {site.contact.email}
                </a>
              </li>
            ) : null}
            {site?.contact.phone ? (
              <li>
                <a
                  href={`tel:${site.contact.phone.replace(/\s+/g, "")}`}
                  className="hover:text-fg-2"
                >
                  {site.contact.phone}
                </a>
              </li>
            ) : null}
            {site?.contact.address ? (
              <li className="font-normal text-fg-2">{site.contact.address}</li>
            ) : null}
          </ul>
        </div>

        {socials.length ? (
          <div>
            <h2 className="eb mb-4">Social</h2>
            <ul
              className="flex flex-col gap-2 font-medium"
              aria-label="Social media"
            >
              {socials.map((s) => (
                <li key={s.href}>
                  <a
                    href={s.href}
                    rel="noopener noreferrer"
                    target="_blank"
                    className="hover:text-fg-2"
                  >
                    {s.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>

      <p className="eb mt-14 flex flex-wrap items-center justify-between gap-3 border-t border-line-2 pt-6">
        <span>
          © {year} {name}
        </span>
        <span className="flex flex-wrap gap-x-5 gap-y-2">
          <SmartLink
            to="/privacy"
            className="underline-offset-4 hover:underline"
          >
            Privacy
          </SmartLink>
          <button
            type="button"
            className="underline-offset-4 hover:underline"
            onClick={openCookieSettings}
          >
            Cookie settings
          </button>
        </span>
      </p>
    </footer>
  );
}
