import { useEffect, useRef, useState } from "react";
import { Link, useFetcher } from "react-router";

import { ACCEPT, ACCEPT_HINT, kindForFile } from "~/lib/dashboard/media";

/*
 * Upload a file to the library (dashboard-api.md §5).
 *
 * 1. Ask the server how to upload (intent=sign → media/upload-url/).
 * 2. "direct" (no bucket, e.g. local and e2e): send the whole form, file
 *    included, to this page's action, which passes it on to media/.
 *    "presigned": the browser PUTs the file straight to the bucket, so big
 *    files never pass through our server, then the action saves the details
 *    with the bucket key (intent=confirm).
 *
 * Without JavaScript the form still posts (intent=upload) and the server
 * does every step itself.
 */

export type SignResult =
  | { intent: "sign"; ok: true; method: "direct" }
  | { intent: "sign"; ok: true; method: "presigned"; upload_url: string; key: string; headers: Record<string, string> }
  | { intent: "sign"; ok: false; errors: Record<string, string | undefined> };

export type UploadResult =
  | { intent: "upload"; ok: true; asset: { id: number; title: string } }
  | { intent: "upload"; ok: false; errors: Record<string, string | undefined> };

type Errors = Record<string, string | undefined>;

export function UploadPanel({
  collections,
  open,
  last,
}: {
  collections: { id: number; name: string }[];
  open: boolean;
  /** The no-JavaScript upload's result, from the page's actionData. */
  last?: UploadResult | null;
}) {
  const sign = useFetcher<SignResult>();
  const upload = useFetcher<UploadResult>();
  const pending = useRef<FormData | null>(null);
  const message = useRef<HTMLParagraphElement>(null);
  const [localErrors, setLocalErrors] = useState<Errors>({});
  const [sending, setSending] = useState(false);
  const [decorative, setDecorative] = useState(false);
  const [kind, setKind] = useState<string>("image");
  const panel = useRef<HTMLDetailsElement>(null);

  // The header's Upload button links to #upload: open the panel and go to it.
  useEffect(() => {
    const openFromHash = () => {
      if (window.location.hash !== "#upload" || !panel.current) return;
      panel.current.open = true;
      panel.current.scrollIntoView({ block: "start" });
      panel.current.querySelector<HTMLInputElement>("#up-file")?.focus();
    };
    openFromHash();
    window.addEventListener("hashchange", openFromHash);
    return () => window.removeEventListener("hashchange", openFromHash);
  }, []);

  // Step 2, once the server has said how to upload.
  useEffect(() => {
    const reply = sign.data;
    const form = pending.current;
    if (sign.state !== "idle" || !reply || !form) return;
    pending.current = null;
    if (!reply.ok) return; // shown from sign.data below
    if (reply.method === "direct") {
      form.set("intent", "upload");
      void upload.submit(form, { method: "post", encType: "multipart/form-data" });
      return;
    }
    const toBucket = async () => {
      setSending(true);
      try {
        const res = await fetch(reply.upload_url, { method: "PUT", headers: reply.headers, body: form.get("file") as File });
        if (!res.ok) throw new Error(`Bucket answered ${res.status}`);
        form.delete("file");
        form.set("intent", "confirm");
        form.set("key", reply.key);
        await upload.submit(form, { method: "post", encType: "multipart/form-data" });
      } catch (error) {
        console.error("[media] upload to storage failed:", error);
        setLocalErrors({ form: "The file didn't reach storage. Check your connection and try again." });
      } finally {
        setSending(false);
      }
    };
    void toBucket();
  }, [sign.state, sign.data, upload]);

  const result = upload.data ?? last ?? null;
  const done = result?.ok ? result.asset : null;
  const signErrors = sign.data && !sign.data.ok ? sign.data.errors : {};

  // After a successful upload the form starts again: new inputs (its key) and
  // fresh choices (set while rendering, React's way to reset state on a change).
  const [resetFor, setResetFor] = useState<number | null>(null);
  if (done && done.id !== resetFor) {
    setResetFor(done.id);
    setDecorative(false);
    setKind("image");
    setLocalErrors({});
  }

  // Move focus to the outcome, so screen-reader users hear it.
  useEffect(() => {
    if (upload.state === "idle" && upload.data) message.current?.focus();
  }, [upload.state, upload.data]);

  const busy = sign.state !== "idle" || upload.state !== "idle" || sending;
  const errors: Errors = { ...(result && !result.ok ? result.errors : {}), ...signErrors, ...localErrors };
  const altRequired = kind === "image" && !decorative;

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const file = form.get("file");
    if (!(file instanceof File) || !file.size) {
      setLocalErrors({ file: "Choose a file to upload." });
      return;
    }
    const fileKind = kindForFile(file.type, file.name);
    form.set("kind", fileKind);
    if (fileKind === "image" && form.get("is_decorative") !== "on" && !String(form.get("alt_text") ?? "").trim()) {
      setLocalErrors({ alt_text: "Alt text is required so screen-reader users understand the image." });
      return;
    }
    setLocalErrors({});
    pending.current = form;
    void sign.submit(
      { intent: "sign", filename: file.name, content_type: file.type, size: String(file.size), kind: fileKind },
      { method: "post" },
    );
  }

  const describedBy = (name: string, hint?: string) => [hint, errors[name] ? `up-${name}-error` : ""].filter(Boolean).join(" ") || undefined;

  return (
    <details ref={panel} id="upload" className="panel media-upload" open={open || undefined}>
      <summary className="media-upload-summary">
        <span className="dash-h2">Upload a file</span>
        <span className="text-sm text-fg-2">Images, documents and video files</span>
      </summary>

      <form
        key={done?.id ?? "new"}
        method="post"
        encType="multipart/form-data"
        onSubmit={onSubmit}
        className="grid gap-4 pt-4"
        aria-label="Upload a file"
        noValidate
      >
        <input type="hidden" name="intent" value="upload" />

        {done ? (
          <p ref={message} tabIndex={-1} role="status" className="dash-success">
            Uploaded “{done.title}”.{" "}
            <Link to={`/dashboard/media/${done.id}`} className="underline underline-offset-4">
              Open it to set the focal point
            </Link>
          </p>
        ) : null}
        {errors.form ? (
          <p ref={done ? undefined : message} tabIndex={-1} role="alert" className="auth-error">
            {errors.form}
          </p>
        ) : null}

        <div className="field">
          <label htmlFor="up-file">File</label>
          <input
            id="up-file"
            name="file"
            type="file"
            accept={ACCEPT}
            required
            className="input media-file"
            aria-describedby={describedBy("file", "up-file-hint")}
            aria-invalid={errors.file ? true : undefined}
            onChange={(e) => {
              const f = e.currentTarget.files?.[0];
              setKind(f ? kindForFile(f.type, f.name) : "image");
            }}
          />
          <p id="up-file-hint" className="text-sm text-fg-2">
            {ACCEPT_HINT}
          </p>
          {errors.file ? (
            <p id="up-file-error" className="field-error">
              {errors.file}
            </p>
          ) : null}
        </div>

        <div className="media-pair">
          <div className="field">
            <label htmlFor="up-title">Title</label>
            <input id="up-title" name="title" className="input" maxLength={200} aria-describedby="up-title-hint" />
            <p id="up-title-hint" className="text-sm text-fg-2">
              Only staff see this. Leave it empty to use the file name.
            </p>
          </div>
          <div className="field">
            <label htmlFor="up-collection">Collection</label>
            <select id="up-collection" name="collection" className="input" defaultValue="">
              <option value="">No collection</option>
              {collections.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {kind === "image" ? (
          <>
            <div className="field">
              <label htmlFor="up-alt">Alt text{altRequired ? "" : " (not needed)"}</label>
              <textarea
                id="up-alt"
                name="alt_text"
                rows={2}
                maxLength={300}
                required={altRequired}
                disabled={!altRequired}
                className="input textarea media-textarea-short"
                aria-describedby={describedBy("alt_text", "up-alt-hint")}
                aria-invalid={errors.alt_text ? true : undefined}
              />
              <p id="up-alt-hint" className="text-sm text-fg-2">
                Say what the picture shows, as you would to someone who can't see it. For example: “The couple’s first dance under string lights.”
              </p>
              {errors.alt_text ? (
                <p id="up-alt_text-error" className="field-error">
                  {errors.alt_text}
                </p>
              ) : null}
            </div>
            <label className="media-check">
              <input type="checkbox" name="is_decorative" checked={decorative} onChange={(e) => setDecorative(e.currentTarget.checked)} />
              <span>
                This image is only decoration
                <span className="block text-sm text-fg-2">Screen readers will skip it. Use this for textures and backgrounds, never for photos of people or work.</span>
              </span>
            </label>
          </>
        ) : null}

        <div className="media-pair">
          <div className="field">
            <label htmlFor="up-credit">Credit</label>
            <input id="up-credit" name="credit" className="input" maxLength={150} placeholder="Photographer or source" />
          </div>
          <div className="field">
            <label htmlFor="up-licence">Licence</label>
            <input id="up-licence" name="licence" className="input" maxLength={150} placeholder="For example: Bezaleel own work, CC BY 4.0" />
          </div>
        </div>

        <p>
          <button type="submit" className="btn btn-lg btn-primary" disabled={busy}>
            {busy ? "Uploading…" : "Upload"}
          </button>
        </p>
      </form>
    </details>
  );
}
