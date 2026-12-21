import { Link } from "react-router";

import type { Route } from "./+types/journal";
import {
  DemoTag,
  PostRow,
  formatDate,
  readingTime,
} from "~/components/journal/PostMeta";
import { ResponsiveImage } from "~/components/media/ResponsiveImage";
import { ClosingCta } from "~/components/page/ClosingCta";
import { PageHero } from "~/components/page/PageHero";
import { apiGet } from "~/lib/api/client.server";
import { postsPageSchema } from "~/lib/api/schemas";
import { buildMeta } from "~/lib/seo";

export const handle = { navTone: "dark" };

export async function loader({ request }: Route.LoaderArgs) {
  const page = Math.max(
    1,
    Number(new URL(request.url).searchParams.get("page")) || 1,
  );
  const posts = await apiGet(`/posts/?page=${page}`, postsPageSchema);
  return { posts, page };
}

export function meta({ matches, location }: Route.MetaArgs) {
  return buildMeta(
    { matches, location },
    {
      fallbackTitle: "Journal",
      fallbackDescription:
        "Notes from the set and the edit suite: how we plan, light, stream and cut, and the stories behind the work.",
      crumbs: [{ name: "Journal", path: "/journal" }],
    },
  );
}

export default function Journal({ loaderData }: Route.ComponentProps) {
  const { posts, page } = loaderData;
  const [lead, ...rest] =
    page === 1 ? posts.results : [undefined, ...posts.results];

  return (
    <>
      <PageHero
        eyebrow="Journal"
        title="Journal"
        sub="Notes from the set and the edit suite: how we plan, light, stream and cut, and the stories behind the work."
        overWidth="narrow"
        over={
          lead ? (
            <Link
              to={`/journal/${lead.slug}`}
              className="frame journal-lead group"
            >
              <div
                className="journal-lead-inner"
                data-empty={lead.cover ? undefined : ""}
              >
                {lead.cover ? (
                  <ResponsiveImage
                    image={{ ...lead.cover, alt: "" }}
                    sizes="(min-width: 1040px) 980px, 92vw"
                    priority
                    className="photo-card-img"
                  />
                ) : null}
                <span className="journal-lead-copy">
                  <span className="eb flex-wrap gap-x-3 gap-y-1 !text-white/80">
                    <span>Latest</span>
                    <time dateTime={lead.published_at}>
                      {formatDate(lead.published_at)}
                    </time>
                    {lead.reading_minutes ? (
                      <span>{readingTime(lead.reading_minutes)}</span>
                    ) : null}
                    {lead.is_demo ? <DemoTag dark /> : null}
                  </span>
                  <span id="lead-title" className="h3 max-w-[22ch] text-white">
                    {lead.title}
                  </span>
                  <span className="max-w-[52ch] text-white/80">
                    {lead.excerpt}
                  </span>
                </span>
              </div>
            </Link>
          ) : null
        }
      />

      {rest.length ? (
        <section className="w mt-(--gap)" aria-labelledby="more-heading">
          <div className="mb-[clamp(20px,2.4vw,36px)] grid gap-[clamp(12px,1.4vw,20px)]">
            <p className="eb">{page === 1 ? "More stories" : `Page ${page}`}</p>
            <h2 id="more-heading" className="h2 max-w-[16ch]">
              From the studio.
            </h2>
          </div>
          <ul className="post-list">
            {rest.map((post) =>
              post ? (
                <li key={post.slug}>
                  <PostRow post={post} />
                </li>
              ) : null,
            )}
          </ul>
        </section>
      ) : null}

      {!posts.results.length ? (
        <section className="w mt-(--gap) text-center">
          <p className="sub text-fg-2">
            No stories yet. The first one is on its way.
          </p>
        </section>
      ) : null}

      {posts.previous || posts.next ? (
        <nav
          className="w mt-12 flex items-center justify-between gap-4"
          aria-label="Journal pages"
        >
          {posts.previous ? (
            <Link
              to={page - 1 > 1 ? `?page=${page - 1}` : "."}
              className="btn btn-soft"
              rel="prev"
            >
              ← Newer stories
            </Link>
          ) : (
            <span />
          )}
          {posts.next ? (
            <Link to={`?page=${page + 1}`} className="btn btn-soft" rel="next">
              Older stories →
            </Link>
          ) : null}
        </nav>
      ) : null}

      <ClosingCta secondary={{ label: "See the work", href: "/portfolio" }} />
    </>
  );
}
