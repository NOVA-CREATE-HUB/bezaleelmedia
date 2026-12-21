import { useEffect, useMemo, useRef, useState } from "react";
import { Form, Link, useNavigation } from "react-router";

import { STATUS_LABEL, TYPES, itemName, type MediaChoice, type TypeDef } from "~/lib/dashboard/content";
import type { ActionResult, EditorData } from "~/lib/dashboard/content.server";

import { BlocksEditor } from "./BlocksEditor";
import { FieldInput, ImagePick, TextInput, type FieldContext } from "./fields";
import { useMediaPicker } from "./MediaPicker";

/*
 * The content editor: the type's fields in two columns, the SEO panel, and
 * a workflow bar along the bottom whose buttons follow the role and the
 * item's status. Every value lives in one object, posted as JSON with the
 * button's intent; the route's action saves first and then runs the step.
 *
 * Key the component by the item's version, so a save that changes the item
 * starts the form again from what the server now holds.
 */

const SITE = "Bezaleel Media Production";

function publicPath(def: TypeDef, values: Record<string, unknown>, slug: string): string | null {
  if (def.type === "projects") return `/portfolio/${String(values.slug || slug || "your-project")}`;
  if (def.type === "services") return `/services/${String(values.slug || slug || "your-service")}`;
  if (def.type === "pages") return String(values.path || "/your-page");
  if (def.type === "posts") return `/journal/${String(values.slug || slug || "your-post")}`;
  return null;
}

function SeoPanel({ def, ctx, slug }: { def: TypeDef; ctx: FieldContext; slug: string }) {
  const seo = (ctx.values.seo ?? {}) as { title: string; description: string; share_image: number | null };
  const set = (patch: Partial<typeof seo>) => ctx.set("seo", { ...seo, ...patch });
  const name = String(ctx.values.title ?? "").trim();
  const shownTitle = seo.title.trim() || (name ? `${name} | ${SITE}` : SITE);
  const shownDescription =
    seo.description.trim() || String(ctx.values.summary ?? ctx.values.intro ?? ctx.values.excerpt ?? "").trim() || "The site's default description is used.";
  const path = publicPath(def, ctx.values, slug);
  return (
    <section className="panel grid content-start gap-4" aria-labelledby="seo-title">
      <div className="grid gap-1">
        <h2 id="seo-title" className="dash-h2">
          Search and sharing
        </h2>
        <p className="text-sm text-fg-2">Optional. Left empty, the title and summary are used.</p>
      </div>
      <TextInput
        id="f-seo-title"
        label="Search title"
        value={seo.title}
        max={70}
        error={ctx.errors["seo.title"]}
        onChange={(title) => set({ title })}
      />
      <TextInput
        id="f-seo-description"
        label="Search description"
        value={seo.description}
        max={160}
        multiline
        rows={3}
        error={ctx.errors["seo.description"]}
        onChange={(description) => set({ description })}
      />
      <ImagePick
        id="f-seo-share_image"
        label="Image for social shares"
        value={seo.share_image}
        ctx={ctx}
        hint="Shown when the link is shared on WhatsApp or social media. Left empty, the cover is used."
        error={ctx.errors["seo.share_image"]}
        onChange={(share_image) => set({ share_image })}
      />
      <div className="seo-preview" aria-label="How it may look in search results" role="group">
        <p className="text-sm font-medium text-fg-2">Search preview</p>
        <p className="seo-preview-url">bezaleelmedia.com{path ?? ""}</p>
        <p className="seo-preview-title">{shownTitle}</p>
        <p className="seo-preview-desc">{shownDescription}</p>
      </div>
    </section>
  );
}

export type Intent = "create" | "save" | "submit" | "publish" | "unpublish" | "reject" | "preview" | "delete";

function WorkflowBar({ def, data, dirty, busy }: { def: TypeDef; data: EditorData; dirty: boolean; busy: Intent | null }) {
  const [confirm, setConfirm] = useState<"reject" | "delete" | null>(null);
  const confirmRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (confirm) confirmRef.current?.querySelector<HTMLElement>("textarea, button")?.focus();
  }, [confirm]);

  const isNew = data.id === null;
  const status = data.status;
  const { publish: canPublish, delete: canDelete } = data.can;
  const btn = (intent: Intent, label: string, busyLabel: string, cls = "btn-secondary") => (
    <button type="submit" name="intent" value={intent} className={`btn ${cls}`} disabled={busy !== null}>
      {busy === intent ? busyLabel : label}
    </button>
  );
  const deleteButton = canDelete ? (
    <button type="button" className="btn btn-danger content-delete" onClick={() => setConfirm("delete")} disabled={busy !== null}>
      Delete
    </button>
  ) : null;

  let buttons: React.ReactNode;
  let note = "";
  if (isNew) {
    buttons = btn("create", def.workflow ? "Create draft" : `Add ${def.noun}`, "Creating…", "btn-primary");
    note = def.workflow ? "It stays a private draft until it is published." : "";
  } else if (!def.workflow) {
    buttons = (
      <>
        {btn("save", "Save", "Saving…", "btn-primary")}
        {deleteButton}
      </>
    );
  } else if (data.readOnly) {
    buttons = def.preview ? btn("preview", "Preview", "Getting preview…") : null;
    note = "Live on the website.";
  } else {
    const preview = def.preview ? btn("preview", "Preview", "Getting preview…") : null;
    if (status === "draft") {
      buttons = (
        <>
          {btn("save", "Save draft", "Saving…")}
          {preview}
          {btn("submit", "Send for review", "Sending…", canPublish ? "btn-secondary" : "btn-primary")}
          {canPublish ? btn("publish", "Publish", "Publishing…", "btn-primary") : null}
          {deleteButton}
        </>
      );
      note = canPublish ? "" : "A Publisher puts it live after review.";
    } else if (status === "in_review") {
      buttons = (
        <>
          {btn("save", "Save", "Saving…", canPublish ? "btn-secondary" : "btn-primary")}
          {preview}
          {canPublish ? (
            <>
              <button type="button" className="btn btn-secondary" onClick={() => setConfirm("reject")} disabled={busy !== null}>
                Send back
              </button>
              {btn("publish", "Publish", "Publishing…", "btn-primary")}
            </>
          ) : null}
          {deleteButton}
        </>
      );
      note = canPublish ? "Waiting for your review." : "Waiting for a Publisher to check it.";
    } else {
      buttons = (
        <>
          {btn("save", "Save changes", "Saving…", "btn-primary")}
          {preview}
          {btn("unpublish", "Unpublish", "Unpublishing…")}
          {deleteButton}
        </>
      );
      note = "Live. Changes show on the website as soon as you save.";
    }
  }

  return (
    <div className="content-bar" role="region" aria-label="Save and publish">
      {confirm === "reject" ? (
        <div ref={confirmRef} className="content-confirm">
          <div className="field">
            <label htmlFor="reject-note">What needs changing?</label>
            <textarea
              id="reject-note"
              name="note"
              rows={3}
              maxLength={1000}
              className="input textarea"
              placeholder="For example: add the client's name and a stronger cover photo."
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="submit" name="intent" value="reject" className="btn btn-primary" disabled={busy !== null}>
              {busy === "reject" ? "Sending back…" : "Send back to draft"}
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => setConfirm(null)}>
              Cancel
            </button>
          </div>
        </div>
      ) : confirm === "delete" ? (
        <div ref={confirmRef} className="content-confirm" role="group" aria-labelledby="delete-warning">
          <p id="delete-warning" className="font-medium">
            Delete this {def.noun} for good? This can't be undone.
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="submit" name="intent" value="delete" className="btn btn-danger" disabled={busy !== null}>
              {busy === "delete" ? "Deleting…" : "Yes, delete it"}
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => setConfirm(null)}>
              Keep it
            </button>
          </div>
        </div>
      ) : null}
      <div className="content-bar-row">
        <p className="content-bar-state">
          {data.status && def.workflow && !isNew ? (
            <span className="status-chip" data-status={data.status}>
              {STATUS_LABEL[data.status] ?? data.status}
            </span>
          ) : null}
          <span className="text-sm text-fg-2">{dirty ? "Unsaved changes" : note || (data.updated ? `Saved ${data.updated}` : "")}</span>
        </p>
        <div className="content-bar-actions">{buttons}</div>
      </div>
    </div>
  );
}

function Notice({ result, created }: { result: ActionResult | undefined; created: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (result) ref.current?.focus();
  }, [result]);
  if (result?.ok) {
    return (
      <div ref={ref} tabIndex={-1} role="status" className="dash-success">
        <p>{result.message}</p>
        {result.previewUrl ? (
          <p className="pt-1 font-normal">
            <a href={result.previewUrl} target="_blank" rel="noopener" className="font-medium underline underline-offset-4">
              Open the preview<span className="sr-only"> (opens in a new tab)</span>
            </a>{" "}
            The link works for one hour.
          </p>
        ) : null}
      </div>
    );
  }
  if (result && !result.ok) {
    return (
      <div ref={ref} tabIndex={-1} role="alert" className="auth-error">
        <p>{result.message}</p>
        {result.checklist.length ? (
          <ul className="content-checklist">
            {result.checklist.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        ) : null}
      </div>
    );
  }
  if (created) {
    return (
      <p role="status" className="dash-success">
        Created. Keep going, and save as you work.
      </p>
    );
  }
  return null;
}

export function ContentEditor({ data, result, created }: { data: EditorData; result: ActionResult | undefined; created: boolean }) {
  const def = TYPES[data.type];
  const [values, setValues] = useState(data.values);
  const [images, setImages] = useState<Record<number, MediaChoice>>(data.images);
  const { open: openPicker, picker } = useMediaPicker();
  const navigation = useNavigation();
  const initial = useMemo(() => JSON.stringify(data.values), [data.values]);
  const payload = JSON.stringify(values);
  const dirty = payload !== initial;
  const busy = navigation.state === "submitting" ? ((navigation.formData?.get("intent") as Intent | null) ?? "save") : null;
  const errors = result && !result.ok ? result.errors : {};

  // Closing the tab or reloading with unsaved changes asks first.
  useEffect(() => {
    if (!dirty || data.readOnly) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, data.readOnly]);

  const ctx: FieldContext = {
    values,
    set: (name, value) => setValues((v) => ({ ...v, [name]: value })),
    errors,
    options: data.options,
    images,
    remember: (choice) => setImages((m) => ({ ...m, [choice.id]: choice })),
    openPicker,
  };

  const name = !String(values[def.nameField] ?? "").trim() && data.id === null ? `New ${def.noun}` : itemName(def, values);
  const knownFields = new Set([...def.groups.flatMap((g) => g.fields.map((f) => f.name)), "seo.title", "seo.description", "seo.share_image"]);
  const otherErrors = Object.entries(errors).filter(([k]) => !knownFields.has(k));
  const main = def.groups.filter((g) => !g.side);
  const side = def.groups.filter((g) => g.side);

  const group = (g: (typeof def.groups)[number]) => {
    const gid = `g-${g.title.toLowerCase().replace(/\W+/g, "-")}`;
    return (
      <section key={g.title} className="panel grid content-start gap-5" aria-labelledby={gid}>
        <h2 id={gid} className="dash-h2">
          {g.title}
        </h2>
        {g.fields.map((f) =>
          f.kind === "blocks" ? (
            <BlocksEditor key={f.name} name={f.name} label={f.label} hint={f.hint} ctx={ctx} />
          ) : (
            <FieldInput key={f.name} field={f} ctx={ctx} />
          ),
        )}
      </section>
    );
  };

  return (
    <>
      <Form method="post" className="content-editor" noValidate>
        <input type="hidden" name="payload" value={payload} />
        <input type="hidden" name="dirty" value={dirty ? "1" : "0"} />
        <input type="hidden" name="name" value={name} />

        <p>
          <Link to={`/dashboard/content/${def.type}`} className="back-link">
            ← All {def.plural.toLowerCase()}
          </Link>
        </p>
        <header className="dash-head">
          <div>
            <h1 className="dash-title break-words">{name}</h1>
            <p className="dash-head-sub">
              {data.id === null ? (def.workflow ? `A new ${def.noun}, private until it is published.` : `A new ${def.noun}.`) : def.label}
              {data.fromCustomer ? " · Sent by a customer" : ""}
            </p>
          </div>
        </header>

        <Notice result={result} created={created && !result} />
        {otherErrors.length ? (
          <ul className="auth-error grid gap-1">
            {otherErrors.map(([k, v]) => (
              <li key={k}>{v}</li>
            ))}
          </ul>
        ) : null}
        {data.readOnly ? (
          <p className="content-readonly">Only a Publisher can edit live work. Ask a Publisher or unpublish it first.</p>
        ) : null}

        <fieldset disabled={data.readOnly} className="content-cols">
          <legend className="sr-only">{def.label} details</legend>
          <div className="content-main">{main.map(group)}</div>
          <div className="content-side">
            {side.map(group)}
            {def.seo ? <SeoPanel def={def} ctx={ctx} slug={data.slug} /> : null}
          </div>
        </fieldset>

        <WorkflowBar def={def} data={data} dirty={dirty} busy={busy} />
      </Form>
      {picker}
    </>
  );
}
