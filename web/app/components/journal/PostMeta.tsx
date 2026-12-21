import { Link } from "react-router";

import { ResponsiveImage } from "~/components/media/ResponsiveImage";
import type { PostCard } from "~/lib/api/schemas";

/** "12 Dec 2026", in Accra time, the same on the server and in the browser. */
export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Accra" });
}

export function readingTime(minutes: number | null | undefined): string | null {
  return minutes ? `${minutes} min read` : null;
}

export function DemoTag({ dark = false }: { dark?: boolean }) {
  return (
    <span className="post-demo" data-dark={dark ? "" : undefined}>
      Demo
    </span>
  );
}

/** One post in the journal list: date, title, excerpt, a small cover. */
export function PostRow({ post }: { post: PostCard }) {
  return (
    <Link to={`/journal/${post.slug}`} className="post-row group">
      <span className="post-row-meta eb">
        <time dateTime={post.published_at}>{formatDate(post.published_at)}</time>
        {post.reading_minutes ? <span>{readingTime(post.reading_minutes)}</span> : null}
        {post.is_demo ? <DemoTag /> : null}
      </span>
      <span className="post-row-copy">
        <span className="post-row-title">{post.title}</span>
        <span className="text-fg-2">{post.excerpt}</span>
      </span>
      {post.cover ? (
        <ResponsiveImage image={{ ...post.cover, alt: "" }} sizes="(min-width: 1024px) 220px, 92vw" className="post-row-img" />
      ) : null}
    </Link>
  );
}
