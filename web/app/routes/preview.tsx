import { data } from "react-router";
import { z } from "zod";

import type { Route } from "./+types/preview";
import { Blocks } from "~/components/page/Blocks";
import { PageHero } from "~/components/page/PageHero";
import { apiUrl } from "~/lib/api/client.server";
import { cmsPageSchema, homeSchema, postDetailSchema, projectDetailSchema, serviceDetailSchema } from "~/lib/api/schemas";
import { env } from "~/lib/env.server";
import { siteFromMatches } from "~/lib/root-data";

import Home from "./home";
import Post from "./post";
import Project from "./project";
import Service from "./service";

/*
 * /preview?content_type=&token=: a draft as visitors will see it, from a
 * signed link the dashboard makes (GET /api/v1/preview/, public-api.md §5).
 * It reuses the public pages' own views, so the preview is the real page.
 * The link lasts an hour; after that the page says how to get a new one.
 * Never indexed.
 */

export const handle = { navTone: "dark" };

const KNOWN = ["portfolio.project", "services.service", "pages.page", "blog.post", "common.homepage"] as const;
type Known = (typeof KNOWN)[number];

const previewMeta = z
  .object({ preview: z.object({ status: z.string().optional() }).optional() })
  .passthrough();

/*
 * React Router hands a route's component its data from the route that is
 * showing, so the public views below read the preview's own loader data.
 * That data therefore uses their names: `project`, `service` and `others`,
 * `post` and `more`, `home`.
 */
type Loaded =
  | { kind: "portfolio.project"; status: string; title: string; project: z.infer<typeof projectDetailSchema> }
  | { kind: "services.service"; status: string; title: string; service: z.infer<typeof serviceDetailSchema>; others: [] }
  | { kind: "pages.page"; status: string; title: string; page: z.infer<typeof cmsPageSchema> }
  | { kind: "blog.post"; status: string; title: string; post: z.infer<typeof postDetailSchema>; more: [] }
  | { kind: "common.homepage"; status: string; title: string; home: z.infer<typeof homeSchema> }
  | { kind: "problem"; status: string; title: string; message: string };

function problem(message: string, status: number) {
  return data<Loaded>(
    { kind: "problem", status: "", title: "Preview unavailable", message },
    { status, headers: { "X-Robots-Tag": "noindex" } },
  );
}

export async function loader({ request }: Route.LoaderArgs) {
  const url = new URL(request.url);
  const contentType = url.searchParams.get("content_type") ?? "";
  const token = url.searchParams.get("token") ?? "";
  if (!(KNOWN as readonly string[]).includes(contentType) || !token) {
    return problem(
      "This preview link is incomplete. Open a new preview from the dashboard.",
      400,
    );
  }

  let response: Response;
  try {
    response = await fetch(
      apiUrl(
        `/preview/?${new URLSearchParams({ content_type: contentType, token })}`,
      ),
      {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(env.API_TIMEOUT_MS),
      },
    );
  } catch (error) {
    console.error("[preview] API unreachable:", error);
    return problem(
      "We couldn't reach the studio server. Try the preview again in a moment.",
      503,
    );
  }
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const detail =
      typeof body?.detail === "string"
        ? body.detail
        : "This preview link has expired. Open a new preview from the dashboard.";
    return problem(detail, response.status === 403 ? 403 : 400);
  }

  const status = previewMeta.safeParse(body).data?.preview?.status ?? "draft";
  const kind = contentType as Known;
  const headers = { "X-Robots-Tag": "noindex", "Cache-Control": "no-store" };
  const fail = (issues: z.ZodError) => {
    console.error(
      `[preview] ${kind} shape:`,
      issues.issues.map((i) => i.path.join(".")).join(", "),
    );
    return problem(
      "This item is missing something the page needs (often a cover image with renditions). Check it in the dashboard.",
      422,
    );
  };

  if (kind === "portfolio.project") {
    const parsed = projectDetailSchema.safeParse(body);
    if (!parsed.success) return fail(parsed.error);
    return data<Loaded>(
      { kind, status, title: parsed.data.title, project: parsed.data },
      { headers },
    );
  }
  if (kind === "services.service") {
    const parsed = serviceDetailSchema.safeParse(body);
    if (!parsed.success) return fail(parsed.error);
    return data<Loaded>(
      {
        kind,
        status,
        title: parsed.data.title,
        service: parsed.data,
        others: [],
      },
      { headers },
    );
  }
  if (kind === "pages.page") {
    const parsed = cmsPageSchema.safeParse(body);
    if (!parsed.success) return fail(parsed.error);
    return data<Loaded>(
      { kind, status, title: parsed.data.title, page: parsed.data },
      { headers },
    );
  }
  if (kind === "blog.post") {
    // A draft has no publishing date yet: the preview shows today's.
    const parsed = postDetailSchema.extend({ published_at: z.string().nullable() }).safeParse(body);
    if (!parsed.success) return fail(parsed.error);
    const post = { ...parsed.data, published_at: parsed.data.published_at ?? new Date().toISOString() };
    return data<Loaded>({ kind, status, title: post.title, post, more: [] }, { headers });
  }
  const parsed = homeSchema.safeParse(body);
  if (!parsed.success) return fail(parsed.error);
  return data<Loaded>(
    { kind, status, title: "Homepage", home: parsed.data },
    { headers },
  );
}

export function meta({ loaderData, matches }: Route.MetaArgs) {
  const site =
    siteFromMatches(matches)?.site_name ?? "Bezaleel Media Production";
  return [{ title: `Preview: ${loaderData?.title ?? "Preview"} | ${site}` }];
}

const STATUS_WORDS: Record<string, string> = {
  draft: "Draft. Not on the website yet.",
  in_review: "In review. Not on the website yet.",
  published: "Live on the website.",
};

function Banner({ status }: { status: string }) {
  return (
    <aside className="preview-banner" aria-label="Preview">
      <span className="eb">Preview</span>
      <span>{STATUS_WORDS[status] ?? "Not on the website yet."}</span>
    </aside>
  );
}

// The public views read their data from the preview's loader (see Loaded).
type Props<T> = T extends (props: infer P) => unknown ? P : never;
const fromRoute = {} as Props<typeof Project> & Props<typeof Service> & Props<typeof Post> & Props<typeof Home>;

export default function Preview({ loaderData }: Route.ComponentProps) {
  const loaded = loaderData as Loaded;
  if (loaded.kind === "problem") {
    return (
      <>
        <PageHero
          eyebrow="Preview"
          title="This preview isn't available"
          sub={loaded.message}
        />
        <div className="h-[clamp(64px,8vw,120px)]" />
      </>
    );
  }
  let page: React.ReactNode;
  if (loaded.kind === "portfolio.project") {
    page = <Project {...fromRoute} />;
  } else if (loaded.kind === "services.service") {
    page = <Service {...fromRoute} />;
  } else if (loaded.kind === "blog.post") {
    page = <Post {...fromRoute} />;
  } else if (loaded.kind === "common.homepage") {
    page = <Home {...fromRoute} />;
  } else {
    const p = loaded.page;
    page = (
      <>
        <PageHero eyebrow="Page" title={p.title} sub={p.intro || undefined} />
        <div className="w mt-[clamp(48px,6vw,96px)] mb-[clamp(64px,8vw,120px)]">
          <Blocks blocks={p.body} />
        </div>
      </>
    );
  }
  return (
    <>
      {page}
      <Banner status={loaded.status} />
    </>
  );
}
