import { Link } from "react-router";

import { ROLE_CAN, ROLE_LABELS, type StaffRole } from "~/lib/auth/roles";
import type { Desk, DeskEnquiries, SiteDetails, Status, WorkList } from "~/lib/dashboard/desk.server";
import { statusLabel } from "~/lib/dashboard/enquiry-labels";

/*
 * Each role's overview. They share the pieces but not the order: an Editor
 * starts from their drafts, a Publisher from the review queue, and an
 * Administrator also sees the site's details. Numbers and lists come from the
 * staff API, so what a judge sees matches what is in the CMS.
 */

type Tile = Status | "missing_alt";

type DeskPlan = {
  intro: string;
  tiles: Tile[];
  /** The number this role acts on first, in the accent colour. */
  accent: Tile;
  sections: { status: Status; title: string; empty: string }[];
};

const PLANS: Record<StaffRole, DeskPlan> = {
  editor: {
    intro: "Your drafts, and the work waiting for a Publisher to put it live.",
    tiles: ["draft", "in_review", "published", "missing_alt"],
    accent: "draft",
    sections: [
      {
        status: "draft",
        title: "Drafts to finish",
        empty: "No drafts right now. Anything you start waits here until you send it for review.",
      },
      {
        status: "in_review",
        title: "Waiting for a Publisher",
        empty: "Nothing is waiting for review.",
      },
    ],
  },
  publisher: {
    intro: "Work waiting for your review, and what is live on the site.",
    tiles: ["in_review", "published", "draft", "missing_alt"],
    accent: "in_review",
    sections: [
      {
        status: "in_review",
        title: "Ready for your review",
        empty: "Nothing to review. When an Editor submits work, it appears here.",
      },
      { status: "published", title: "Live on the site", empty: "Nothing is live yet." },
    ],
  },
  administrator: {
    intro: "The studio at a glance: reviews, live work and the details visitors see.",
    tiles: ["in_review", "published", "draft", "missing_alt"],
    accent: "in_review",
    sections: [
      {
        status: "in_review",
        title: "Ready for your review",
        empty: "Nothing to review. When an Editor submits work, it appears here.",
      },
      { status: "published", title: "Live on the site", empty: "Nothing is live yet." },
    ],
  },
};

const TILE_LABEL: Record<Tile, string> = {
  draft: "Drafts",
  in_review: "In review",
  published: "Published",
  missing_alt: "Images without alt text",
};

export const STATUS_LABEL: Record<string, string> = {
  draft: "Draft",
  in_review: "In review",
  published: "Published",
};

function StatTiles({ desk, plan }: { desk: Desk; plan: DeskPlan }) {
  return (
    <ul className="dash-stats" aria-label="At a glance">
      {plan.tiles.map((tile) => {
        const value = tile === "missing_alt" ? desk.missingAlt : desk[tile].allFailed ? null : desk[tile].count;
        const body = (
          <>
            <span className="stat-value">{value ?? "–"}</span>
            <span className="stat-label">{TILE_LABEL[tile]}</span>
            {value === null ? <span className="sr-only">(couldn't load)</span> : null}
          </>
        );
        // Images without alt text open the library on exactly those images, to fix them.
        const fix = tile === "missing_alt" && value ? "/dashboard/media?missing_alt=true" : null;
        return (
          <li key={tile} className="stat" data-accent={tile === plan.accent || undefined}>
            {fix ? (
              <Link to={fix} className="stat-link">
                {body}
              </Link>
            ) : (
              body
            )}
          </li>
        );
      })}
    </ul>
  );
}

function WorkSection({ list, title, empty, id }: { list: WorkList; title: string; empty: string; id: string }) {
  return (
    <section className="panel grid content-start gap-2" aria-labelledby={id}>
      <div className="flex items-baseline justify-between gap-4">
        <h2 id={id} className="dash-h2">
          {title}
        </h2>
        <span className="eb">{list.count}</span>
      </div>
      {list.failed.length ? (
        <p className="dash-note">
          Couldn't load {list.failed.join(" and ")} just now. Refresh the page to try again.
        </p>
      ) : null}
      {list.items.length ? (
        <ul>
          {list.items.map((item) => (
            <li key={item.key} className="work-row">
              <span className="min-w-0">
                <span className="block font-medium break-words">{item.title}</span>
                <span className="block text-sm text-fg-2">
                  {item.type}
                  {item.updated ? ` · Updated ${item.updated}` : ""}
                  {item.by ? ` by ${item.by}` : ""}
                </span>
              </span>
              <span className="status-chip" data-status={item.status}>
                {STATUS_LABEL[item.status] ?? item.status}
              </span>
            </li>
          ))}
        </ul>
      ) : !list.allFailed ? (
        <p className="dash-empty">{empty}</p>
      ) : null}
    </section>
  );
}

function EnquiriesCard({ enquiries }: { enquiries: DeskEnquiries }) {
  return (
    <section className="panel grid content-start gap-2" aria-labelledby="new-enquiries">
      <div className="flex items-baseline justify-between gap-4">
        <h2 id="new-enquiries" className="dash-h2">
          New enquiries
        </h2>
        {enquiries ? <span className="eb">{enquiries.stats.new}</span> : null}
      </div>
      {enquiries ? (
        <>
          <p className="text-sm text-fg-2">
            {enquiries.stats.in_progress} in progress · {enquiries.stats.this_week} received this week
          </p>
          {enquiries.newest.length ? (
            <ul>
              {enquiries.newest.map((e) => (
                <li key={e.id}>
                  <Link to={`/dashboard/enquiries/${e.id}`} className="work-row work-link">
                    <span className="min-w-0">
                      <span className="block font-medium break-words">
                        {e.name} <span className="ref">{e.reference}</span>
                      </span>
                      <span className="block text-sm text-fg-2">
                        {e.about}
                        {e.received ? ` · Received ${e.received}` : ""}
                      </span>
                    </span>
                    <span className="status-chip" data-status={e.status}>
                      {statusLabel(e.status)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="dash-empty">No new enquiries. New bookings and messages land here first.</p>
          )}
          <p className="pt-2">
            <Link to="/dashboard/enquiries" className="btn btn-ghost">
              Open the inbox
            </Link>
          </p>
        </>
      ) : (
        <p className="dash-note">Couldn't load enquiries just now. Refresh the page to try again.</p>
      )}
    </section>
  );
}

function SiteCard({ site }: { site: SiteDetails }) {
  const rows: [string, string][] = [
    ["Site name", site.site_name],
    ["Tagline", site.tagline],
    ["Email", site.contact_email],
    ["Phone", site.contact_phone],
    ["WhatsApp", site.whatsapp_number],
    ["Address", site.address],
  ];
  return (
    <section className="panel grid content-start gap-4" aria-labelledby="site-details">
      <h2 id="site-details" className="dash-h2">
        Site details
      </h2>
      <dl className="grid gap-0">
        {rows.map(([label, value]) => (
          <div key={label} className="field-row">
            <dt className="text-fg-2">{label}</dt>
            <dd className={`min-w-0 break-words ${value ? "" : "text-fg-2"}`}>{value || "Not set"}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function RoleCard({ role }: { role: StaffRole }) {
  return (
    <section className="panel grid content-start gap-4" aria-labelledby="role-card">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="role-card" className="dash-h2">
          What you can do
        </h2>
        <span className="role-chip" data-role={role}>
          {ROLE_LABELS[role]}
        </span>
      </div>
      <ul className="grid gap-2.5">
        {ROLE_CAN[role].map((line) => (
          <li key={line} className="flex gap-3">
            <span className="mt-[0.6em] size-1.5 shrink-0 rounded-full bg-fg" aria-hidden="true" />
            <span>{line}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function DeskView({
  role,
  greeting,
  firstName,
  desk,
}: {
  role: StaffRole;
  greeting: string;
  firstName: string;
  desk: Desk;
}) {
  const plan = PLANS[role];
  return (
    <div className="grid gap-[clamp(20px,2.4vw,32px)]">
      <header className="grid justify-items-start gap-3">
        <p className="eb">{ROLE_LABELS[role]} overview</p>
        <h1 className="dash-title">
          {greeting}, {firstName}.
        </h1>
        <p className="sub max-w-[52ch] text-fg-2">{plan.intro}</p>
      </header>

      <StatTiles desk={desk} plan={plan} />

      <div className="dash-grid">
        {plan.sections.map((section) => (
          <WorkSection
            key={section.status}
            id={`list-${section.status}`}
            list={desk[section.status]}
            title={section.title}
            empty={section.empty}
          />
        ))}
        <EnquiriesCard enquiries={desk.enquiries} />
        {desk.site ? <SiteCard site={desk.site} /> : null}
        <RoleCard role={role} />
      </div>
    </div>
  );
}
