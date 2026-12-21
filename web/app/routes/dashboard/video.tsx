import { useEffect, useRef } from "react";
import { data, Form, Link, redirect, useNavigation, useSearchParams } from "react-router";

import type { Route } from "./+types/video";
import { DashboardError } from "~/components/dashboard/DashboardError";
import { UsageList } from "~/components/dashboard/media/UsageList";
import { VIDEO_FIELDS, VideoFields, videoBody } from "~/components/dashboard/media/VideoFields";
import { ApiError } from "~/lib/api/client.server";
import { requireStaff } from "~/lib/auth/session.server";
import { when } from "~/lib/dashboard/format";
import { firstMessage, PROVIDER_LABEL, type Usage } from "~/lib/dashboard/media";
import { errorsFrom, getVideo, idParam, pickableImages, pickableVideoFiles, send } from "~/lib/dashboard/media.server";

/*
 * /dashboard/videos/:id: one video. Watch it, change its details and its
 * place in the showreel, and (Publishers and up) delete it. A video that a
 * project or page still shows can't be deleted (409).
 */

function videoId(params: Route.LoaderArgs["params"]): number {
  const id = idParam(params.id);
  if (!id) throw data("Not found", { status: 404 });
  return id;
}

/** Only these hosts may be framed: the backend makes the embed addresses. */
function safeEmbed(url: string): string | null {
  try {
    const host = new URL(url).hostname;
    return ["www.youtube-nocookie.com", "www.youtube.com", "player.vimeo.com"].includes(host) ? url : null;
  } catch {
    return null;
  }
}

export async function loader({ request, params }: Route.LoaderArgs) {
  const id = videoId(params);
  const staff = await requireStaff(request);
  let video;
  try {
    video = await getVideo(staff, id);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) throw data("Not found", { status: 404 });
    throw error;
  }
  const [images, files] = await Promise.all([pickableImages(staff), pickableVideoFiles(staff)]);
  return data(
    {
      video,
      embed: video.provider === "file" ? null : safeEmbed(video.embed_url),
      provider: PROVIDER_LABEL[video.provider] ?? "Video",
      updated: when(video.updated_at),
      images,
      files,
      canDelete: staff.me.permissions.can_delete,
    },
    { headers: staff.headers },
  );
}

type Result =
  | { intent: "save"; ok: true }
  | { intent: "save"; ok: false; errors: Record<string, string | undefined> }
  | { intent: "delete"; ok: false; message: string; usages: Usage[] };

export async function action({ request, params }: Route.ActionArgs) {
  const id = videoId(params);
  const staff = await requireStaff(request);
  const form = await request.formData();

  if (form.get("intent") === "delete") {
    if (form.get("confirm") !== "yes") {
      return data<Result>({ intent: "delete", ok: false, message: "Tick the box to confirm you want to delete this video.", usages: [] }, { headers: staff.headers });
    }
    const reply = await send(staff, "DELETE", `/dashboard/videos/${id}/`);
    if (reply.status === 204) {
      throw redirect(`/dashboard/videos?deleted=${encodeURIComponent(String(form.get("title") ?? "the video").slice(0, 80))}`, { headers: staff.headers });
    }
    const body = (reply.body ?? {}) as { usages?: Usage[] };
    return data<Result>(
      {
        intent: "delete",
        ok: false,
        message:
          reply.status === 409
            ? `${firstMessage(reply.body) ?? "This video is in use."} Remove it from these places first, then delete it.`
            : (firstMessage(reply.body) ?? "The video wasn't deleted. Please try again."),
        usages: Array.isArray(body.usages) ? body.usages : [],
      },
      { headers: staff.headers },
    );
  }

  const reply = await send(staff, "PATCH", `/dashboard/videos/${id}/`, videoBody(form));
  if (reply.status === 200) return data<Result>({ intent: "save", ok: true }, { headers: staff.headers });
  return data<Result>(
    { intent: "save", ok: false, errors: errorsFrom(reply, VIDEO_FIELDS, "Your changes weren't saved. Please try again.") },
    { headers: staff.headers },
  );
}

export function meta({ loaderData }: Route.MetaArgs) {
  return [{ title: `${loaderData?.video.title ?? "Video"} | Videos | Bezaleel Studio` }, { name: "robots", content: "noindex" }];
}

export default function VideoPage({ loaderData, actionData }: Route.ComponentProps) {
  const { video: v, embed, provider, updated, images, files, canDelete } = loaderData;
  const navigation = useNavigation();
  const [params] = useSearchParams();
  const busy = navigation.state === "submitting";
  const intent = busy ? navigation.formData?.get("intent") : null;
  const saved = useRef<HTMLParagraphElement>(null);
  const failed = useRef<HTMLParagraphElement>(null);
  const deleteMsg = useRef<HTMLParagraphElement>(null);
  const save = actionData?.intent === "save" ? actionData : null;
  const del = actionData?.intent === "delete" ? actionData : null;
  const errors = save && !save.ok ? save.errors : {};

  useEffect(() => {
    if (!actionData) return;
    if (actionData.intent === "delete") deleteMsg.current?.focus();
    else (actionData.ok ? saved : failed).current?.focus();
  }, [actionData]);

  return (
    <div className="grid gap-[clamp(20px,2.4vw,32px)]">
      <p>
        <Link to="/dashboard/videos" className="back-link">
          ← All videos
        </Link>
      </p>
      <header className="grid justify-items-start gap-3">
        <p className="eb">{provider}</p>
        <h1 className="dash-title break-words">{v.title}</h1>
        <p className="flex flex-wrap items-center gap-3 text-fg-2">
          {v.is_main_showreel ? (
            <span className="status-chip" data-status="published">
              Main showreel
            </span>
          ) : v.is_showreel ? (
            <span className="status-chip" data-status="in_review">
              In the showreel
            </span>
          ) : null}
          <span>Last changed {updated}</span>
          {v.is_demo ? <span className="dash-demo">Demo</span> : null}
        </p>
      </header>

      {params.get("added") && !actionData ? (
        <p role="status" className="dash-success">
          Video added.
        </p>
      ) : null}

      <div className="dash-grid">
        <section className="panel grid content-start gap-4" aria-labelledby="watch">
          <h2 id="watch" className="dash-h2">
            Watch
          </h2>
          {embed ? (
            <div className="media-video-frame">
              <iframe
                src={embed}
                title={`${v.title} (video player)`}
                loading="lazy"
                allow="encrypted-media; picture-in-picture; fullscreen"
                referrerPolicy="strict-origin-when-cross-origin"
              />
            </div>
          ) : v.provider === "file" && v.url ? (
            <video className="media-preview" src={v.url} controls preload="metadata" aria-label={`${v.title} (video player)`} />
          ) : (
            <p className="dash-note">This video can't be played here. Check its link.</p>
          )}
          {v.url ? (
            <p>
              <a href={v.url} target="_blank" rel="noopener" className="underline underline-offset-4">
                Open it on {provider}
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            </p>
          ) : null}
        </section>

        <section className="panel grid content-start gap-4" aria-labelledby="video-details">
          <h2 id="video-details" className="dash-h2">
            Details
          </h2>
          {save?.ok ? (
            <p ref={saved} tabIndex={-1} role="status" className="dash-success">
              Saved.
            </p>
          ) : null}
          {save && !save.ok ? (
            <p ref={failed} tabIndex={-1} role="alert" className="auth-error">
              {errors.form ?? "Check the fields marked below."}
            </p>
          ) : null}
          <Form method="post" className="grid gap-4" key={v.updated_at}>
            <input type="hidden" name="intent" value="save" />
            <VideoFields prefix="edit" values={v} images={images} files={files} errors={errors} />
            <p>
              <button type="submit" className="btn btn-lg btn-ink" disabled={busy}>
                {intent === "save" ? "Saving…" : "Save"}
              </button>
            </p>
          </Form>
        </section>

        {canDelete ? (
          <section className="panel grid content-start gap-3" aria-labelledby="delete-video">
            <h2 id="delete-video" className="dash-h2">
              Delete this video
            </h2>
            <p className="text-sm text-fg-2">This removes the video from the library. A YouTube or Vimeo video stays on YouTube or Vimeo.</p>
            {del ? (
              <div className="grid gap-2">
                <p ref={deleteMsg} tabIndex={-1} role="alert" className="auth-error">
                  {del.message}
                </p>
                {del.usages.length ? <UsageList usages={del.usages} /> : null}
              </div>
            ) : null}
            <Form method="post" className="grid gap-3">
              <input type="hidden" name="intent" value="delete" />
              <input type="hidden" name="title" value={v.title} />
              <label className="media-check">
                <input type="checkbox" name="confirm" value="yes" required />
                <span>Yes, delete this video</span>
              </label>
              <p>
                <button type="submit" className="btn media-btn-delete" disabled={busy}>
                  {intent === "delete" ? "Deleting…" : "Delete video"}
                </button>
              </p>
            </Form>
          </section>
        ) : null}
      </div>
    </div>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return <DashboardError error={error} />;
}
