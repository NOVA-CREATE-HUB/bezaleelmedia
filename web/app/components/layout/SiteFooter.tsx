import { SmartLink } from "~/components/layout/SmartLink";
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

export function SiteFooter({ site }: { site: Site | null }) {
  const year = new Date().getFullYear();
  const name = site?.site_name ?? "Bezaleel Media Production";
  const nav = footerNav(site);
  const socials = SOCIAL_PLATFORMS.flatMap((p) => {
    const href = site?.social[p];
    return href ? [{ label: SOCIAL_LABELS[p], href }] : [];
  });

  return (
    <footer className="mt-(--section-gap) border-t border-line">
      <div className="frame grid gap-12 py-16 md:grid-cols-[2fr_1fr_1fr]">
        <div className="flex flex-col gap-4">
          <p className="font-display text-title">Bezaleel</p>
          {site?.tagline ? <p className="max-w-md text-muted">{site.tagline}</p> : null}
        </div>

        {nav.length ? (
          <nav aria-label="Footer">
            <h2 className="label mb-4 text-muted">Explore</h2>
            <ul className="flex flex-col gap-2">
              {nav.map((item) => (
                <li key={item.href}>
                  <SmartLink to={item.href} newTab={item.open_in_new_tab} className="hover:text-safelight">
                    {item.label}
                  </SmartLink>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}

        <div>
          <h2 className="label mb-4 text-muted">Contact</h2>
          <ul className="flex flex-col gap-2">
            {site?.contact.email ? (
              <li>
                <a href={`mailto:${site.contact.email}`} className="break-all hover:text-safelight">
                  {site.contact.email}
                </a>
              </li>
            ) : null}
            {site?.contact.phone ? (
              <li>
                <a href={`tel:${site.contact.phone.replace(/\s+/g, "")}`} className="hover:text-safelight">
                  {site.contact.phone}
                </a>
              </li>
            ) : null}
            {site?.contact.address ? <li className="text-muted">{site.contact.address}</li> : null}
          </ul>
          {socials.length ? (
            <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2" aria-label="Social media">
              {socials.map((s) => (
                <li key={s.href}>
                  <a href={s.href} rel="noopener noreferrer" target="_blank" className="label text-muted hover:text-bone">
                    {s.label}
                  </a>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </div>

      <div className="frame flex flex-col gap-2 border-t border-line py-6 sm:flex-row sm:justify-between">
        <p className="label text-muted">
          © {year} {name}
        </p>
      </div>
    </footer>
  );
}
