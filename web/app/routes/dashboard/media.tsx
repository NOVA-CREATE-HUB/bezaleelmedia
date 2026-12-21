import { data, Form, Link, useNavigation, useSearchParams } from "react-router";
import { useLiveSearch } from "~/lib/dashboard/useLiveSearch";

import type { Route } from "./+types/media";
import { DashboardError } from "~/components/dashboard/DashboardError";
import { MediaThumb } from "~/components/dashboard/media/MediaThumb";
import { UploadPanel, type SignResult, type UploadResult } from "~/components/dashboard/media/UploadPanel";
import { requireStaff, type Staff } from "~/lib/auth/session.server";
import { KIND_FILTER_LABEL, MEDIA_KINDS, fileSize, firstMessage, kindForFile, kindLabel, mediaHref, missingAlt, parseTags, readMediaFilters } from "~/lib/dashboard/media";
import {
  countMissingAlt,
  errorsFrom,
  listCollections,
  listMedia,
  MEDIA_PAGE_SIZE,
  send,
  sendMultipart,
  type Reply,
} from "~/lib/dashboard/media.server";

/*
 * /dashboard/media: the media library. Every staff role can upload and fill
 * in details; deleting is on each file's page (Publishers and up). The
 * filters live in the address, so the overview's "Images without alt text"
 * can link straight to ?missing_alt=true.
 */

export async function loader({ request }: Route.LoaderArgs) {
  const staff = await requireStaff(request);
  const filters = readMediaFilters(new URL(request.url));
  const [list, collections, missing] = await Promise.all([listMedia(staff, filters), listCollections(staff), countMissingAlt(staff)]);
  return data(
    {
      filters,
      count: list.count,
      pageSize: MEDIA_PAGE_SIZE,
      pages: Math.max(1, Math.ceil(list.count / MEDIA_PAGE_SIZE)),
      items: list.results.map((a) => ({
        id: a.id,
        kind: a.kind,
        title: a.title || "Untitled",
        image: a.image,
        size: fileSize(a.file_size),
        missingAlt: missingAlt(a),
        demo: a.is_demo,
      })),
      collections,
      missing,
      canDelete: staff.me.permissions.can_delete,
    },
    { headers: staff.headers },
  );
}

type CollectionResult = { intent: "collection"; ok: boolean; message: string };
type ActionResult = SignResult | UploadResult | CollectionResult;

/** The details sent with every upload, from the form. */
function details(form: FormData) {
  const collection = String(form.get("collection") ?? "");
  return {
    title: String(form.get("title") ?? "").trim(),
    alt_text: String(form.get("alt_text") ?? "").trim(),
    is_decorative: form.get("is_decorative") === "on",
    credit: String(form.get("credit") ?? "").trim(),
    licence: String(form.get("licence") ?? "").trim(),
    collection: collection ? Number(collection) : null,
    tags: parseTags(String(form.get("tags") ?? "")),
  };
}

const UPLOAD_FIELDS = ["file", "title", "alt_text", "collection", "credit", "licence"];
const UPLOAD_FAILED = "The file wasn't uploaded. Please try again.";

function uploaded(reply: Reply): UploadResult {
  const body = (reply.body ?? {}) as { id?: number; title?: string };
  if (reply.status === 201 && typeof body.id === "number") {
    return { intent: "upload", ok: true, asset: { id: body.id, title: body.title || "Untitled" } };
  }
  return { intent: "upload", ok: false, errors: errorsFrom(reply, UPLOAD_FIELDS, UPLOAD_FAILED) };
}

/** POST media/ as multipart with the file (the backend's "direct" method). */
function sendDirect(staff: Staff, file: File, kind: string, form: FormData) {
  const d = details(form);
  const out = new FormData();
  out.set("file", file, file.name);
  out.set("kind", kind);
  for (const [k, v] of Object.entries(d)) {
    if (k === "tags") (v as string[]).forEach((t) => out.append("tags", t));
    else if (v !== null && v !== "") out.set(k, typeof v === "boolean" ? (v ? "true" : "false") : String(v));
  }
  return sendMultipart(staff, "/dashboard/media/", out);
}

async function signUpload(staff: Staff, file: { name: string; type: string; size: number }, kind: string): Promise<Reply> {
  return send(staff, "POST", "/dashboard/media/upload-url/", { filename: file.name, content_type: file.type, size: file.size, kind });
}

export async function action({ request }: Route.ActionArgs) {
  const staff = await requireStaff(request);
  const form = await request.formData();
  const intent = String(form.get("intent") ?? "");
  const reply = (body: ActionResult) => data(body, { headers: staff.headers });

  // Step 1 of the browser-led upload: how should this file travel?
  if (intent === "sign") {
    const file = { name: String(form.get("filename") ?? ""), type: String(form.get("content_type") ?? ""), size: Number(form.get("size") ?? 0) };
    const r = await signUpload(staff, file, String(form.get("kind") ?? "image"));
    const body = (r.body ?? {}) as { method?: string; upload_url?: string; key?: string; headers?: Record<string, string> };
    if (r.status === 200 && body.method === "direct") return reply({ intent: "sign", ok: true, method: "direct" });
    if (r.status === 200 && body.method === "presigned" && body.upload_url && body.key) {
      return reply({ intent: "sign", ok: true, method: "presigned", upload_url: body.upload_url, key: body.key, headers: body.headers ?? {} });
    }
    return reply({ intent: "sign", ok: false, errors: errorsFrom(r, UPLOAD_FIELDS, UPLOAD_FAILED) });
  }

  // The file is already in the bucket: save its details against the key.
  if (intent === "confirm") {
    const r = await send(staff, "POST", "/dashboard/media/", { ...details(form), key: String(form.get("key") ?? ""), kind: String(form.get("kind") ?? "image") });
    return reply(uploaded(r));
  }

  // The file came with the form: the direct method, or the no-JavaScript path.
  if (intent === "upload") {
    const file = form.get("file");
    if (!(file instanceof File) || !file.size) {
      return reply({ intent: "upload", ok: false, errors: { file: "Choose a file to upload." } });
    }
    const kind = String(form.get("kind") || kindForFile(file.type, file.name));
    const signed = await signUpload(staff, file, kind);
    const how = (signed.body ?? {}) as { method?: string; upload_url?: string; key?: string; headers?: Record<string, string> };
    if (signed.status !== 200) return reply({ intent: "upload", ok: false, errors: errorsFrom(signed, UPLOAD_FIELDS, UPLOAD_FAILED) });
    if (how.method === "presigned" && how.upload_url && how.key) {
      // Without JavaScript the server carries the file to the bucket itself.
      try {
        const put = await fetch(how.upload_url, { method: "PUT", headers: how.headers ?? {}, body: file });
        if (!put.ok) throw new Error(`Bucket answered ${put.status}`);
      } catch (error) {
        console.error("[media] server upload to storage failed:", error);
        return reply({ intent: "upload", ok: false, errors: { form: "The file didn't reach storage. Please try again." } });
      }
      return reply(uploaded(await send(staff, "POST", "/dashboard/media/", { ...details(form), key: how.key, kind })));
    }
    return reply(uploaded(await sendDirect(staff, file, kind, form)));
  }

  if (intent === "collection-create" || intent === "media-collection-rename") {
    const name = String(form.get("name") ?? "").trim();
    if (!name) return reply({ intent: "collection", ok: false, message: "Give the collection a name." });
    const id = Number(form.get("id"));
    const r =
      intent === "collection-create"
        ? await send(staff, "POST", "/dashboard/collections/", { name })
        : await send(staff, "PATCH", `/dashboard/collections/${id}/`, { name });
    const ok = r.status === 200 || r.status === 201;
    const fallback = intent === "collection-create" ? "The collection wasn't added." : "The collection wasn't renamed.";
    return reply({
      intent: "collection",
      ok,
      message: ok ? (intent === "collection-create" ? `Added “${name}”.` : `Renamed to “${name}”.`) : (firstMessage(r.body) ?? fallback),
    });
  }

  if (intent === "collection-delete") {
    const r = await send(staff, "DELETE", `/dashboard/collections/${Number(form.get("id"))}/`);
    const ok = r.status === 204;
    return reply({
      intent: "collection",
      ok,
      message: ok ? "Collection removed. Its files stay in the library." : (firstMessage(r.body) ?? "The collection wasn't removed."),
    });
  }

  return reply({ intent: "collection", ok: false, message: "That action isn't available here." });
}

export function meta() {
  return [{ title: "Media library | Bezaleel Studio" }, { name: "robots", content: "noindex" }];
}

export default function MediaPage({ loaderData, actionData }: Route.ComponentProps) {
  const { filters, count, pageSize, pages, items, collections, missing, canDelete } = loaderData;
  const liveSearch = useLiveSearch(filters.q);
  const navigation = useNavigation();
  const [params] = useSearchParams();
  const loading = navigation.state === "loading" && navigation.location?.pathname === "/dashboard/media";
  const filtered = Boolean(filters.q || filters.kind || filters.collection || filters.missingAlt);
  const collectionResult = actionData && actionData.intent === "collection" ? actionData : null;
  const uploadResult = actionData && actionData.intent === "upload" ? actionData : null;
  const first = count ? (filters.page - 1) * pageSize + 1 : 0;
  const last = Math.min(count, filters.page * pageSize);
  const deleted = params.get("deleted");

  return (
    <div className="grid gap-[clamp(20px,2.4vw,32px)]">
      <header className="dash-head">
        <div>
          <h1 className="dash-title">Media</h1>
          <p className="dash-head-sub">
            Every photo, document and video file the website uses. Give each image alt text, and a focal point so crops keep the subject in frame.
          </p>
        </div>
        <div className="dash-actions">
          <a href="#upload" className="btn btn-primary">
            Upload
          </a>
        </div>
      </header>

      {deleted ? (
        <p role="status" className="dash-success">
          Deleted “{deleted}”.
        </p>
      ) : null}

      {missing ? (
        <p className="media-alt-banner">
          <span>
            {missing === 1 ? "1 image has" : `${missing} images have`} no alt text yet. Screen readers can't describe them.
          </span>
          {filters.missingAlt ? null : (
            <Link to={mediaHref(filters, { missingAlt: true })} className="btn btn-secondary">
              Show them
            </Link>
          )}
        </p>
      ) : null}

      <UploadPanel collections={collections} open={count === 0 && !filtered} last={uploadResult} />

      <Form
        key={`${filters.kind}|${filters.collection}|${filters.missingAlt}`}
        method="get"
        className="media-filters"
        role="search"
        aria-label="Filter the library"
      >
        <div className="field media-filter-search">
          <label htmlFor="q" className="sr-only">
            Search
          </label>
          <input id="q" name="q" type="search" defaultValue={filters.q} {...liveSearch} placeholder="Search titles, alt text, tags or credits" className="input" />
        </div>
        <fieldset className="media-chips">
          <legend className="sr-only">Type</legend>
          {[["", "All"] as const, ...MEDIA_KINDS.map((k) => [k, KIND_FILTER_LABEL[k]] as const)].map(([value, label]) => (
            <label key={value || "all"} className="pick media-chip">
              <input type="radio" name="kind" value={value} defaultChecked={filters.kind === value} className="sr-only" />
              <span>{label}</span>
            </label>
          ))}
        </fieldset>
        <div className="field media-filter-collection">
          <label htmlFor="collection" className="sr-only">
            Collection
          </label>
          <select id="collection" name="collection" defaultValue={filters.collection} className="input">
            <option value="">All collections</option>
            {collections.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <label className="media-check media-filters-check">
          <input type="checkbox" name="missing_alt" value="true" defaultChecked={filters.missingAlt} />
          <span>Only images without alt text</span>
        </label>
        <div className="flex items-center gap-2">
          <button type="submit" className="btn btn-secondary media-filter-btn">
            Show
          </button>
          {filtered ? (
            <Link to="/dashboard/media" className="btn btn-secondary media-filter-btn">
              Clear
            </Link>
          ) : null}
        </div>
      </Form>

      <section className="grid gap-4" aria-labelledby="media-results" aria-busy={loading || undefined}>
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 id="media-results" className="dash-h2">
            {count === 1 ? "1 file" : `${count} files`}
          </h2>
          {items.length ? (
            <p className="text-sm text-fg-2">
              Showing {first} to {last}
            </p>
          ) : null}
        </div>

        {items.length ? (
          <ul className="media-grid">
            {items.map((item) => (
              <li key={item.id}>
                <Link to={`/dashboard/media/${item.id}`} className="pick media-tile">
                  <MediaThumb image={item.image} kind={item.kind} />
                  <span className="media-tile-body">
                    <span className="media-tile-title">{item.title}</span>
                    <span className="media-tile-meta">
                      {kindLabel(item.kind)} · {item.size}
                    </span>
                    {item.missingAlt ? (
                      <span className="status-chip mt-1 justify-self-start" data-status="missing_alt">
                        No alt text
                      </span>
                    ) : null}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="panel dash-empty">
            {filtered
              ? filters.missingAlt
                ? "Every image has alt text. Nice work."
                : "No files match these filters."
              : "No files yet. Upload your first photo above."}
          </p>
        )}

        {pages > 1 ? (
          <nav className="flex flex-wrap items-center justify-between gap-3 pt-2" aria-label="Pages">
            {filters.page > 1 ? (
              <Link to={mediaHref(filters, { page: filters.page - 1 })} className="btn btn-secondary">
                Previous
              </Link>
            ) : (
              <span />
            )}
            <span className="text-sm text-fg-2">
              Page {filters.page} of {pages}
            </span>
            {filters.page < pages ? (
              <Link to={mediaHref(filters, { page: filters.page + 1 })} className="btn btn-secondary">
                Next
              </Link>
            ) : (
              <span />
            )}
          </nav>
        ) : null}
      </section>

      <section className="panel grid content-start gap-4" aria-labelledby="collections">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 id="collections" className="dash-h2">
            Collections
          </h2>
          <span className="text-sm text-fg-2">Group files so they are quicker to find, for example by event or client.</span>
        </div>
        {collectionResult ? (
          <p role={collectionResult.ok ? "status" : "alert"} className={collectionResult.ok ? "dash-success" : "auth-error"}>
            {collectionResult.message}
          </p>
        ) : null}
        {collections.length ? (
          <ul className="grid">
            {collections.map((c) => (
              <li key={c.id} className="work-row media-collection-row">
                <Form method="post" className="media-collection-rename" key={`${c.id}-${c.name}`}>
                  <input type="hidden" name="intent" value="media-collection-rename" />
                  <input type="hidden" name="id" value={c.id} />
                  <label className="sr-only" htmlFor={`col-${c.id}`}>
                    Name of {c.name}
                  </label>
                  <input id={`col-${c.id}`} name="name" defaultValue={c.name} maxLength={80} className="input" />
                  <button type="submit" className="btn btn-secondary">
                    Rename<span className="sr-only"> {c.name}</span>
                  </button>
                </Form>
                <span className="flex flex-wrap items-center gap-3">
                  <Link to={mediaHref({ q: "", kind: "", collection: "", missingAlt: false, page: 1 }, { collection: String(c.id) })} className="text-sm underline underline-offset-4">
                    {c.asset_count === 1 ? "1 file" : `${c.asset_count} files`}
                    <span className="sr-only"> in {c.name}</span>
                  </Link>
                  {canDelete ? (
                    <Form method="post">
                      <input type="hidden" name="intent" value="collection-delete" />
                      <input type="hidden" name="id" value={c.id} />
                      <button type="submit" className="btn btn-danger">
                        Remove<span className="sr-only"> {c.name}</span>
                      </button>
                    </Form>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="dash-empty">No collections yet.</p>
        )}
        <Form method="post" className="media-collection-add" key={collectionResult?.ok ? collectionResult.message : "add"}>
          <input type="hidden" name="intent" value="collection-create" />
          <div className="field">
            <label htmlFor="new-collection">New collection</label>
            <input id="new-collection" name="name" maxLength={80} className="input" placeholder="For example: Weddings 2026" />
          </div>
          <button type="submit" className="btn btn-secondary h-[52px] px-6">
            Add
          </button>
        </Form>
      </section>
    </div>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return <DashboardError error={error} />;
}
