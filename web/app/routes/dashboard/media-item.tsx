import { useEffect, useRef, useState } from "react";
import { data, Form, Link, redirect, useNavigation } from "react-router";

import type { Route } from "./+types/media-item";
import { DashboardError } from "~/components/dashboard/DashboardError";
import { FocalPointPicker } from "~/components/dashboard/media/FocalPointPicker";
import { MediaThumb } from "~/components/dashboard/media/MediaThumb";
import { UsageList } from "~/components/dashboard/media/UsageList";
import { ApiError } from "~/lib/api/client.server";
import { requireStaff } from "~/lib/auth/session.server";
import { when } from "~/lib/dashboard/format";
import { fileSize, firstMessage, kindLabel, missingAlt, parseTags, type Usage } from "~/lib/dashboard/media";
import { assetPatch, assetUsages, errorsFrom, getAsset, idParam, listCollections, send } from "~/lib/dashboard/media.server";

/*
 * /dashboard/media/:id: one file. Preview, the focal point (images), the
 * details every role can edit, where the file is used, and Delete for
 * Publishers and Administrators. The server refuses to delete a file that is
 * in use (409) and says where, so nothing on the site loses its picture.
 */

function assetId(params: Route.LoaderArgs["params"]): number {
  const id = idParam(params.id);
  if (!id) throw data("Not found", { status: 404 });
  return id;
}

export async function loader({ request, params }: Route.LoaderArgs) {
  const id = assetId(params);
  const staff = await requireStaff(request);
  let asset;
  try {
    asset = await getAsset(staff, id);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) throw data("Not found", { status: 404 });
    throw error;
  }
  const [usages, collections] = await Promise.all([assetUsages(staff, id), listCollections(staff)]);
  return data(
    {
      asset,
      usages,
      collections,
      missing: missingAlt(asset),
      uploaded: when(asset.created_at),
      updated: when(asset.updated_at),
      size: fileSize(asset.file_size),
      canDelete: staff.me.permissions.can_delete,
    },
    { headers: staff.headers },
  );
}

const FIELDS = ["title", "alt_text", "is_decorative", "caption", "credit", "licence", "collection", "tags", "focal_point"];

type Result =
  | { intent: "save"; ok: true }
  | { intent: "save"; ok: false; errors: Record<string, string | undefined> }
  | { intent: "delete"; ok: false; message: string; usages: Usage[] };

export async function action({ request, params }: Route.ActionArgs) {
  const id = assetId(params);
  const staff = await requireStaff(request);
  const form = await request.formData();

  if (form.get("intent") === "delete") {
    if (form.get("confirm") !== "yes") {
      return data<Result>({ intent: "delete", ok: false, message: "Tick the box to confirm you want to delete this file.", usages: [] }, { headers: staff.headers });
    }
    const reply = await send(staff, "DELETE", `/dashboard/media/${id}/`);
    if (reply.status === 204) {
      const title = String(form.get("title") ?? "the file").slice(0, 80);
      throw redirect(`/dashboard/media?deleted=${encodeURIComponent(title)}`, { headers: staff.headers });
    }
    const body = (reply.body ?? {}) as { usages?: Usage[] };
    return data<Result>(
      {
        intent: "delete",
        ok: false,
        message:
          reply.status === 409
            ? `${firstMessage(reply.body) ?? "This file is in use."} Swap it out in these places first, then delete it.`
            : (firstMessage(reply.body) ?? "The file wasn't deleted. Please try again."),
        usages: Array.isArray(body.usages) ? body.usages : [],
      },
      { headers: staff.headers },
    );
  }

  const patch = { ...assetPatch(form), tags: parseTags(String(form.get("tags") ?? "")) };
  const reply = await send(staff, "PATCH", `/dashboard/media/${id}/`, patch);
  if (reply.status === 200) return data<Result>({ intent: "save", ok: true }, { headers: staff.headers });
  return data<Result>({ intent: "save", ok: false, errors: errorsFrom(reply, FIELDS, "Your changes weren't saved. Please try again.") }, { headers: staff.headers });
}

export function meta({ loaderData }: Route.MetaArgs) {
  const title = loaderData ? loaderData.asset.title || "Untitled file" : "File";
  return [{ title: `${title} | Media | Bezaleel Studio` }, { name: "robots", content: "noindex" }];
}

function ErrorText({ id, message }: { id: string; message?: string }) {
  return message ? (
    <p id={id} className="field-error">
      {message}
    </p>
  ) : null;
}

export default function MediaItemPage({ loaderData, actionData }: Route.ComponentProps) {
  const { asset: a, usages, collections, missing, uploaded, updated, size, canDelete } = loaderData;
  const navigation = useNavigation();
  const busy = navigation.state === "submitting";
  const savingIntent = busy ? navigation.formData?.get("intent") : null;
  const saved = useRef<HTMLParagraphElement>(null);
  const failed = useRef<HTMLParagraphElement>(null);
  const deleteMsg = useRef<HTMLParagraphElement>(null);
  const [decorative, setDecorative] = useState(a.is_decorative);
  const save = actionData?.intent === "save" ? actionData : null;
  const del = actionData?.intent === "delete" ? actionData : null;
  const errors = save && !save.ok ? save.errors : {};
  const isImage = a.kind === "image";

  useEffect(() => {
    if (!actionData) return;
    if (actionData.intent === "delete") deleteMsg.current?.focus();
    else (actionData.ok ? saved : failed).current?.focus();
  }, [actionData]);

  const described = (name: string, hint?: string) => [hint, errors[name] ? `${name}-error` : ""].filter(Boolean).join(" ") || undefined;

  return (
    <div className="grid gap-[clamp(20px,2.4vw,32px)]">
      <p>
        <Link to="/dashboard/media" className="back-link">
          ← Media library
        </Link>
      </p>
      <header className="dash-head">
        <div>
          <h1 className="dash-title break-words">{a.title || "Untitled"}</h1>
          <p className="dash-head-sub flex flex-wrap items-center gap-x-3 gap-y-2">
            <span>{kindLabel(a.kind)}</span>
            <span>
              Uploaded {uploaded}
              {a.uploaded_by_name ? ` by ${a.uploaded_by_name}` : ""}
            </span>
            {missing ? (
              <span className="status-chip" data-status="missing_alt">
                No alt text
              </span>
            ) : null}
          </p>
        </div>
        <div className="dash-actions">
          <button type="submit" form="media-details" className="btn btn-primary" disabled={busy}>
            {savingIntent === "save" ? "Saving…" : "Save"}
          </button>
        </div>
      </header>

      <Form method="post" id="media-details" className="media-item-grid" key={a.updated_at}>
        <input type="hidden" name="intent" value="save" />

        <section className="panel grid content-start gap-4" aria-labelledby="preview">
          <h2 id="preview" className="dash-h2">
            {isImage ? "Focal point" : "Preview"}
          </h2>
          {isImage && a.image ? (
            <>
              <p className="text-sm text-fg-2">Choose the part of the picture that must never be cropped off, such as a face.</p>
              <FocalPointPicker image={a.image} initial={a.focal_point} />
              <ErrorText id="focal_point-error" message={errors.focal_point} />
            </>
          ) : a.kind === "video" && a.url ? (
            <video className="media-preview" src={a.url} controls preload="metadata" aria-label={`${a.title || "Video file"} (video player)`} />
          ) : (
            <MediaThumb image={a.image} kind={a.kind} sizes="40vw" />
          )}
          <dl>
            <div className="field-row">
              <dt className="text-fg-2">Type</dt>
              <dd>{a.mime_type || kindLabel(a.kind)}</dd>
            </div>
            <div className="field-row">
              <dt className="text-fg-2">Size</dt>
              <dd>
                {size}
                {a.width && a.height ? ` · ${a.width} × ${a.height} pixels` : ""}
              </dd>
            </div>
            <div className="field-row">
              <dt className="text-fg-2">Last changed</dt>
              <dd>{updated}</dd>
            </div>
          </dl>
          {a.url ? (
            <p>
              <a href={a.url} target="_blank" rel="noopener" className="underline underline-offset-4">
                Open the original file<span className="sr-only"> (opens in a new tab)</span>
              </a>
            </p>
          ) : null}
        </section>

        <section className="panel grid content-start gap-4" aria-labelledby="details">
          <h2 id="details" className="dash-h2">
            Details
          </h2>
          {save?.ok ? (
            <p ref={saved} tabIndex={-1} role="status" className="dash-success">
              Saved.
            </p>
          ) : null}
          {errors.form ? (
            <p ref={failed} tabIndex={-1} role="alert" className="auth-error">
              {errors.form}
            </p>
          ) : null}

          <div className="field">
            <label htmlFor="title">Title</label>
            <input id="title" name="title" defaultValue={a.title} maxLength={200} className="input" aria-describedby={described("title")} aria-invalid={errors.title ? true : undefined} />
            <ErrorText id="title-error" message={errors.title} />
          </div>

          {isImage ? (
            <>
              <div className="field">
                <label htmlFor="alt_text">Alt text{decorative ? " (not needed)" : ""}</label>
                <textarea
                  id="alt_text"
                  name="alt_text"
                  rows={3}
                  maxLength={300}
                  defaultValue={a.alt_text}
                  readOnly={decorative}
                  className="input textarea media-textarea-short"
                  aria-describedby={described("alt_text", "alt-hint")}
                  aria-invalid={errors.alt_text ? true : undefined}
                />
                <p id="alt-hint" className="text-sm text-fg-2">
                  Say what the picture shows, as you would to someone who can't see it.
                </p>
                <ErrorText id="alt_text-error" message={errors.alt_text} />
              </div>
              <label className="media-check">
                <input type="checkbox" name="is_decorative" checked={decorative} onChange={(e) => setDecorative(e.currentTarget.checked)} />
                <span>
                  This image is only decoration
                  <span className="block text-sm text-fg-2">Screen readers will skip it.</span>
                </span>
              </label>
              <div className="field">
                <label htmlFor="caption">Caption</label>
                <input id="caption" name="caption" defaultValue={a.caption} maxLength={300} className="input" aria-describedby="caption-hint" />
                <p id="caption-hint" className="text-sm text-fg-2">
                  Shown under the picture on the website, where the design has room for one.
                </p>
              </div>
            </>
          ) : (
            <input type="hidden" name="caption" value={a.caption} />
          )}

          <div className="media-pair">
            <div className="field">
              <label htmlFor="credit">Credit</label>
              <input id="credit" name="credit" defaultValue={a.credit} maxLength={150} className="input" />
            </div>
            <div className="field">
              <label htmlFor="licence">Licence</label>
              <input id="licence" name="licence" defaultValue={a.licence} maxLength={150} className="input" />
            </div>
          </div>

          <div className="media-pair">
            <div className="field">
              <label htmlFor="collection">Collection</label>
              <select id="collection" name="collection" defaultValue={a.collection === null ? "" : String(a.collection)} className="input">
                <option value="">No collection</option>
                {collections.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="tags">Tags</label>
              <input id="tags" name="tags" defaultValue={a.tags.join(", ")} className="input" aria-describedby={described("tags", "tags-hint")} />
              <p id="tags-hint" className="text-sm text-fg-2">
                Separate tags with commas.
              </p>
              <ErrorText id="tags-error" message={errors.tags} />
            </div>
          </div>

          <p>
            <button type="submit" className="btn btn-lg btn-primary" disabled={busy}>
              {savingIntent === "save" ? "Saving changes…" : "Save changes"}
            </button>
          </p>
        </section>
      </Form>

      <div className="dash-grid">
        <section className="panel grid content-start gap-3" aria-labelledby="used">
          <h2 id="used" className="dash-h2">
            Where it's used
          </h2>
          {usages === null ? (
            <p className="dash-note">Couldn't check where this file is used just now.</p>
          ) : usages.length ? (
            <UsageList usages={usages} />
          ) : (
            <p className="dash-empty">Not used anywhere yet.</p>
          )}
        </section>

        {canDelete ? (
          <section className="panel grid content-start gap-3" aria-labelledby="delete">
            <h2 id="delete" className="dash-h2">
              Delete this file
            </h2>
            <p className="text-sm text-fg-2">This removes the file and every size of it for good. Files that are still used on the site can't be deleted.</p>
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
              <input type="hidden" name="title" value={a.title || "the file"} />
              <label className="media-check">
                <input type="checkbox" name="confirm" value="yes" required />
                <span>Yes, delete this file for good</span>
              </label>
              <p>
                <button type="submit" className="btn btn-danger" disabled={busy}>
                  {savingIntent === "delete" ? "Deleting…" : "Delete file"}
                </button>
              </p>
            </Form>
          </section>
        ) : (
          <section className="panel grid content-start gap-2" aria-labelledby="delete-note">
            <h2 id="delete-note" className="dash-h2">
              Deleting files
            </h2>
            <p className="text-fg-2">Only a Publisher or an Administrator can delete files. Ask one if this file should go.</p>
          </section>
        )}
      </div>
    </div>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return <DashboardError error={error} />;
}
