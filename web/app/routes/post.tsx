import { Link } from "react-router";

import type { Route } from "./+types/post";
import {
  DemoTag,
  PostRow,
  formatDate,
  readingTime,
} from "~/components/journal/PostMeta";
import { ResponsiveImage } from "~/components/media/ResponsiveImage";
import { Blocks } from "~/components/page/Blocks";
import { ClosingCta } from "~/components/page/ClosingCta";
import { PageHero } from "~/components/page/PageHero";
import { apiGet } from "~/lib/api/client.server";
import { postDetailSchema, postsPageSchema } from "~/lib/api/schemas";
import { buildMeta, imageUrl, orgRef, pageUrl } from "~/lib/seo";

export const handle = { navTone: "dark" };

export async function loader({ params }: Route.LoaderArgs) {
  const slug = encodeURIComponent(params.slug);
  const [post, latest] = await Promise.all([
    apiGet(`/posts/${slug}/`, postDetailSchema),
    apiGet("/posts/?page_size=4", postsPageSchema).catch(() => null),
  ]);
  const more = (latest?.results ?? [])
    .filter((p) => p.slug !== post.slug)
    .slice(0, 2);
  return { post, more };
}

export function meta({ loaderData, matches, location }: Route.MetaArgs) {
  const post = loaderData?.post;
  if (!post)
    return buildMeta({ matches, location }, { fallbackTitle: "Journal" });
  return buildMeta(
    { matches, location },
    {
      seo: post.seo,
      fallbackTitle: post.title,
      fallbackDescription: post.excerpt,
      image: post.cover,
      type: "article",
      published: post.published_at,
      author: post.author_name || undefined,
      crumbs: [
        { name: "Journal", path: "/journal" },
        { name: post.title, path: `/journal/${post.slug}` },
      ],
      schema: [
        {
          "@type": "BlogPosting",
          headline: post.title,
          description: post.excerpt,
          url: pageUrl(matches, `/journal/${post.slug}`),
          mainEntityOfPage: pageUrl(matches, `/journal/${post.slug}`),
          image: imageUrl(matches, post.cover),
          datePublished: post.published_at,
          author: post.author_name
            ? { "@type": "Person", name: post.author_name }
            : orgRef(matches),
          publisher: orgRef(matches),
          inLanguage: "en-GH",
        },
      ],
    },
  );
}

export default function Post({ loaderData }: Route.ComponentProps) {
  const { post, more } = loaderData;

  return (
    <>
      <PageHero
        eyebrow="Journal"
        title={post.title}
        sub={
          <span className="inline-flex flex-wrap items-center justify-center gap-x-3 gap-y-2 font-mono text-[13px] tracking-wide">
            <time dateTime={post.published_at}>
              {formatDate(post.published_at)}
            </time>
            {post.author_name || post.author ? (
              <span>{post.author_name || post.author}</span>
            ) : null}
            {post.reading_minutes ? (
              <span>{readingTime(post.reading_minutes)}</span>
            ) : null}
            {post.is_demo ? <DemoTag dark /> : null}
          </span>
        }
        overWidth="narrow"
        over={
          post.cover ? (
            <figure className="frame">
              <ResponsiveImage
                image={post.cover}
                sizes="(min-width: 1480px) 1400px, 94vw"
                priority
                className="aspect-[16/9] w-full object-cover"
              />
            </figure>
          ) : null
        }
      />

      <article className="w mt-[clamp(56px,7vw,104px)]" aria-label={post.title}>
        <p className="mx-auto mb-[clamp(28px,3vw,44px)] max-w-[720px] text-[clamp(19px,1.6vw,23px)] leading-snug tracking-tight">
          {post.excerpt}
        </p>
        <Blocks blocks={post.body} />
        <p className="mx-auto mt-[clamp(40px,5vw,72px)] max-w-[720px] border-t border-line pt-6">
          <Link to="/journal" className="btn btn-soft">
            ← All stories
          </Link>
        </p>
      </article>

      {more.length ? (
        <section className="w mt-(--gap)" aria-labelledby="more-heading">
          <div className="mb-[clamp(20px,2.4vw,36px)] grid gap-[clamp(12px,1.4vw,20px)]">
            <p className="eb">Keep reading</p>
            <h2 id="more-heading" className="h2 max-w-[16ch]">
              More from the journal.
            </h2>
          </div>
          <ul className="post-list">
            {more.map((p) => (
              <li key={p.slug}>
                <PostRow post={p} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <ClosingCta />
    </>
  );
}
