import { useEffect, useRef } from "react";
import { data, Form, Link, redirect, useNavigation, useSearchParams } from "react-router";
import { useLiveSearch } from "~/lib/dashboard/useLiveSearch";

import type { Route } from "./+types/videos";
import { DashboardError } from "~/components/dashboard/DashboardError";
import { MediaThumb } from "~/components/dashboard/media/MediaThumb";
import { EMPTY_VIDEO, VIDEO_FIELDS, VideoFields, videoBody } from "~/components/dashboard/media/VideoFields";
import { requireStaff } from "~/lib/auth/session.server";
import { duration, firstMessage, moveId, PROVIDER_LABEL } from "~/lib/dashboard/media";
import { errorsFrom, listVideos, pickableImages, pickableVideoFiles, send } from "~/lib/dashboard/media.server";

/*
 * /dashboard/videos: the videos the site can play (YouTube, Vimeo or an
 * uploaded file), adding one, and the order the showreel plays in.
 * Every staff role can add and edit; deleting is on each video's page.
 */

export async function loader({ request }: Route.LoaderArgs) {
  const staff = await requireStaff(request);
  const url = new URL(request.url);
  const q = (url.searchParams.get("q") ?? "").trim().slice(0, 100);
  const showreelOnly = url.searchParams.get("showreel") === "true";
  const query = new URLSearchParams({ ordering: "-created_at", page_size: "100" });
  if (q) query.set("search", q);
  if (showreelOnly) query.set("is_showreel", "true");
  const reelQuery = new URLSearchParams({ is_showreel: "true", ordering: "showreel_order", page_size: "100" });

  const [list, reel, images, files] = await Promise.all([
    listVideos(staff, query.toString()),
    listVideos(staff, reelQuery.toString()),
    pickableImages(staff),
    pickableVideoFiles(staff),
  ]);
  return data(
    {
      q,
      showreelOnly,
      count: list.count,
      videos: list.results.map((v) => ({
        id: v.id,
        title: v.title,
        provider: PROVIDER_LABEL[v.provider] ?? "Video",
        length: duration(v.duration_seconds),
        poster: v.poster_image,
        inReel: v.is_showreel,
        main: v.is_main_showreel,
        demo: v.is_demo,
      })),
      reel: reel.results.map((v) => ({ id: v.id, title: v.title, main: v.is_main_showreel })),
      images,
      files,
    },
    { headers: staff.headers },
  );
}

type Result =
  | { intent: "create"; ok: false; errors: Record<string, string | undefined> }
  | { intent: "move"; ok: boolean; message: string };

export async function action({ request }: Route.ActionArgs) {
  const staff = await requireStaff(request);
  const form = await request.formData();
  const intent = String(form.get("intent") ?? "");

  if (intent === "move") {
    const ids = String(form.get("order") ?? "")
      .split(",")
      .map(Number)
      .filter((n) => Number.isInteger(n) && n > 0);
    const id = Number(form.get("id"));
    const direction = form.get("direction") === "up" ? "up" : "down";
    const next = moveId(ids, id, direction);
    const reply = await send(staff, "POST", "/dashboard/videos/reorder/", { ids: next });
    const ok = reply.status === 204 || reply.status === 200;
    const title = String(form.get("title") ?? "The video");
    return data<Result>(
      {
        intent: "move",
        ok,
        message: ok
          ? `${title} moved ${direction}, to number ${next.indexOf(id) + 1} of ${next.length}.`
          : (firstMessage(reply.body) ?? "The order wasn't saved. Please try again."),
      },
      { headers: staff.headers },
    );
  }

  const reply = await send(staff, "POST", "/dashboard/videos/", videoBody(form));
  const body = (reply.body ?? {}) as { id?: number };
  if (reply.status === 201 && typeof body.id === "number") {
    throw redirect(`/dashboard/videos/${body.id}?added=1`, { headers: staff.headers });
  }
  return data<Result>(
    { intent: "create", ok: false, errors: errorsFrom(reply, VIDEO_FIELDS, "The video wasn't added. Please try again.") },
    { headers: staff.headers },
  );
}

export function meta() {
  return [{ title: "Videos | Bezaleel Studio" }, { name: "robots", content: "noindex" }];
}

export default function VideosPage({ loaderData, actionData }: Route.ComponentProps) {
  const { q, showreelOnly, count, videos, reel, images, files } = loaderData;
  const liveSearch = useLiveSearch(q);
  const navigation = useNavigation();
  const [params] = useSearchParams();
  const busy = navigation.state === "submitting";
  const failed = useRef<HTMLParagraphElement>(null);
  const create = actionData?.intent === "create" ? actionData : null;
  const move = actionData?.intent === "move" ? actionData : null;
  const filtered = Boolean(q || showreelOnly);
  const order = reel.map((v) => v.id).join(",");

  useEffect(() => {
    if (create) failed.current?.focus();
  }, [create]);

  return (
    <div className="grid gap-[clamp(20px,2.4vw,32px)]">
      <header className="dash-head">
        <div>
          <h1 className="dash-title">Videos</h1>
          <p className="dash-head-sub">Films the site can play, from YouTube, Vimeo or an uploaded file, and the order of the showreel.</p>
        </div>
        <div className="dash-actions">
          <a href="#add-video" className="btn btn-primary">
            Add a video
          </a>
        </div>
      </header>

      {params.get("deleted") ? (
        <p role="status" className="dash-success">
          Deleted “{params.get("deleted")}”.
        </p>
      ) : null}

      <div className="dash-grid">
        <section className="panel grid content-start gap-4" aria-labelledby="add-video">
          <h2 id="add-video" className="dash-h2">
            Add a video
          </h2>
          {create?.errors.form ? (
            <p ref={failed} tabIndex={-1} role="alert" className="auth-error">
              {create.errors.form}
            </p>
          ) : create ? (
            <p ref={failed} tabIndex={-1} role="alert" className="auth-error">
              Check the fields marked below.
            </p>
          ) : null}
          <Form method="post" className="grid gap-4">
            <input type="hidden" name="intent" value="create" />
            <VideoFields prefix="new" values={EMPTY_VIDEO} images={images} files={files} errors={create?.errors ?? {}} />
            <p>
              <button type="submit" className="btn btn-lg btn-primary" disabled={busy}>
                {busy && navigation.formData?.get("intent") === "create" ? "Adding…" : "Add video"}
              </button>
            </p>
          </Form>
        </section>

        <section className="panel grid content-start gap-3" aria-labelledby="reel-order">
          <h2 id="reel-order" className="dash-h2">
            Showreel order
          </h2>
          <p className="text-sm text-fg-2">The showreel page plays these from the top. The main showreel always shows first and largest.</p>
          {move ? (
            <p role={move.ok ? "status" : "alert"} className={move.ok ? "dash-success" : "auth-error"}>
              {move.message}
            </p>
          ) : null}
          {reel.length ? (
            <ol className="grid">
              {reel.map((v, i) => (
                <li key={v.id} className="work-row media-reel-row">
                  <span className="min-w-0">
                    <span className="eb mr-2">{i + 1}</span>
                    <span className="font-medium break-words">{v.title}</span>
                    {v.main ? <span className="status-chip ml-2" data-status="published">Main</span> : null}
                  </span>
                  <span className="flex gap-1.5">
                    {(["up", "down"] as const).map((direction) => (
                      <Form method="post" key={direction}>
                        <input type="hidden" name="intent" value="move" />
                        <input type="hidden" name="id" value={v.id} />
                        <input type="hidden" name="title" value={v.title} />
                        <input type="hidden" name="order" value={order} />
                        <input type="hidden" name="direction" value={direction} />
                        <button
                          type="submit"
                          className="btn btn-secondary media-reel-move"
                          disabled={busy || (direction === "up" ? i === 0 : i === reel.length - 1)}
                        >
                          <span aria-hidden="true">{direction === "up" ? "↑" : "↓"}</span>
                          <span className="sr-only">
                            Move {v.title} {direction}
                          </span>
                        </button>
                      </Form>
                    ))}
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="dash-empty">No showreel videos yet. Tick “Show it on the showreel page” on a video to add it.</p>
          )}
        </section>
      </div>

      <Form key={String(showreelOnly)} method="get" className="media-filters" role="search" aria-label="Filter videos">
        <div className="field media-filter-search">
          <label htmlFor="q" className="sr-only">
            Search
          </label>
          <input id="q" name="q" type="search" defaultValue={q} {...liveSearch} placeholder="Video title" className="input" />
        </div>
        <label className="media-check media-filters-check">
          <input type="checkbox" name="showreel" value="true" defaultChecked={showreelOnly} />
          <span>Only showreel videos</span>
        </label>
        <div className="flex items-center gap-2">
          <button type="submit" className="btn btn-secondary media-filter-btn">
            Show
          </button>
          {filtered ? (
            <Link to="/dashboard/videos" className="btn btn-secondary media-filter-btn">
              Clear
            </Link>
          ) : null}
        </div>
      </Form>

      <section className="grid gap-4" aria-labelledby="video-results">
        <h2 id="video-results" className="dash-h2">
          {count === 1 ? "1 video" : `${count} videos`}
        </h2>
        {videos.length ? (
          <ul className="media-grid">
            {videos.map((v) => (
              <li key={v.id}>
                <Link to={`/dashboard/videos/${v.id}`} className="pick media-tile">
                  <MediaThumb image={v.poster} kind="video" />
                  <span className="media-tile-body">
                    <span className="media-tile-title">{v.title}</span>
                    <span className="media-tile-meta">
                      {v.provider}
                      {v.length ? ` · ${v.length}` : ""}
                    </span>
                    {v.main || v.inReel ? (
                      <span className="flex flex-wrap gap-1.5 pt-1">
                        {v.main ? (
                          <span className="status-chip" data-status="published">
                            Main showreel
                          </span>
                        ) : v.inReel ? (
                          <span className="status-chip" data-status="in_review">
                            In the showreel
                          </span>
                        ) : null}
                      </span>
                    ) : null}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="panel dash-empty">{filtered ? "No videos match these filters." : "No videos yet. Add your first one above."}</p>
        )}
      </section>
    </div>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return <DashboardError error={error} />;
}
