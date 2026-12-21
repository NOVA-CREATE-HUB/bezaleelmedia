import type { ReactNode } from "react";

import type { Field, MediaChoice, Option } from "~/lib/dashboard/content";
import type { Options } from "~/lib/dashboard/content.server";

import type { OpenPicker } from "./MediaPicker";

/*
 * One input per field kind, all controlled: the editor keeps every value
 * in one object and posts it as JSON, so nothing here has a `name`.
 */

export type FieldContext = {
  values: Record<string, unknown>;
  set: (name: string, value: unknown) => void;
  errors: Record<string, string>;
  options: Options;
  images: Record<number, MediaChoice>;
  remember: (choice: MediaChoice) => void;
  openPicker: OpenPicker;
};

export const fieldId = (name: string) => `f-${name.replace(/\./g, "-")}`;

function Described({
  id,
  hint,
  error,
  children,
}: {
  id: string;
  hint?: string;
  error?: string;
  children: (describedBy: string | undefined) => ReactNode;
}) {
  const ids = [hint ? `${id}-hint` : "", error ? `${id}-error` : ""].filter(Boolean).join(" ") || undefined;
  return (
    <>
      {children(ids)}
      {hint ? (
        <p id={`${id}-hint`} className="text-sm text-fg-2">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} className="field-error">
          {error}
        </p>
      ) : null}
    </>
  );
}

function Counter({ value, max }: { value: string; max?: number }) {
  if (!max) return null;
  const over = value.length > max;
  return (
    <span className="content-count" data-over={over || undefined} aria-hidden="true">
      {value.length}/{max}
    </span>
  );
}

export function TextInput({
  id,
  label,
  value,
  onChange,
  max,
  hint,
  error,
  placeholder,
  multiline,
  rows,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  max?: number;
  hint?: string;
  error?: string;
  placeholder?: string;
  multiline?: boolean;
  rows?: number;
}) {
  return (
    <div className="field">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id}>{label}</label>
        <Counter value={value} max={max} />
      </div>
      <Described id={id} hint={max ? [hint, `Up to ${max} characters.`].filter(Boolean).join(" ") : hint} error={error}>
        {(describedBy) =>
          multiline ? (
            <textarea
              id={id}
              rows={rows ?? 4}
              value={value}
              placeholder={placeholder}
              onChange={(e) => onChange(e.target.value)}
              className="input textarea"
              aria-invalid={error ? true : undefined}
              aria-describedby={describedBy}
            />
          ) : (
            <input
              id={id}
              type="text"
              value={value}
              placeholder={placeholder}
              onChange={(e) => onChange(e.target.value)}
              className="input"
              aria-invalid={error ? true : undefined}
              aria-describedby={describedBy}
            />
          )
        }
      </Described>
    </div>
  );
}

/** The chosen image, with buttons to change or remove it. */
export function ImagePick({
  id,
  label,
  value,
  onChange,
  ctx,
  hint,
  error,
}: {
  id: string;
  label: string;
  value: number | null;
  onChange: (v: number | null) => void;
  ctx: FieldContext;
  hint?: string;
  error?: string;
}) {
  const chosen = value ? ctx.images[value] : undefined;
  return (
    <div className="field" role="group" aria-labelledby={`${id}-label`}>
      <p id={`${id}-label`} className="font-medium">
        {label}
      </p>
      <div className="content-image" data-empty={!value || undefined}>
        <span className="content-image-thumb" aria-hidden="true">
          {chosen?.thumb ? <img src={chosen.thumb} alt="" /> : null}
        </span>
        <span className="min-w-0 text-sm">
          {value ? (
            <>
              <span className="block font-medium break-words">{chosen?.title ?? `Image ${value}`}</span>
              {chosen?.missingAlt ? (
                <span className="block text-[#7a3b00]">No alt text yet. Add it in the Media library.</span>
              ) : chosen ? (
                <span className="block break-words text-fg-2">{chosen.alt ? `Alt text: ${chosen.alt}` : "Decorative image"}</span>
              ) : (
                <span className="block text-fg-2">Saved image</span>
              )}
            </>
          ) : (
            <span className="text-fg-2">No image chosen.</span>
          )}
        </span>
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          id={id}
          className="btn btn-secondary"
          aria-describedby={[hint ? `${id}-hint` : "", error ? `${id}-error` : ""].filter(Boolean).join(" ") || undefined}
          onClick={() =>
            ctx.openPicker((c) => {
              ctx.remember(c);
              onChange(c.id);
            }, label)
          }
        >
          {value ? "Change image" : "Choose image"}
        </button>
        {value ? (
          <button type="button" className="btn btn-secondary" onClick={() => onChange(null)}>
            Remove<span className="sr-only"> {label.toLowerCase()}</span>
          </button>
        ) : null}
      </div>
      {hint ? (
        <p id={`${id}-hint`} className="text-sm text-fg-2">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} className="field-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function OptionsMissing({ what }: { what: string }) {
  return <p className="dash-note">Couldn't load the {what} just now. Refresh the page to try again.</p>;
}

/** Up and down buttons for a row in a list. */
export function MoveButtons({
  index,
  count,
  onMove,
  what,
}: {
  index: number;
  count: number;
  onMove: (from: number, to: number) => void;
  what: string;
}) {
  return (
    <>
      <button type="button" className="icon-btn" disabled={index === 0} onClick={() => onMove(index, index - 1)}>
        <span aria-hidden="true">↑</span>
        <span className="sr-only">Move {what} up</span>
      </button>
      <button type="button" className="icon-btn" disabled={index === count - 1} onClick={() => onMove(index, index + 1)}>
        <span aria-hidden="true">↓</span>
        <span className="sr-only">Move {what} down</span>
      </button>
    </>
  );
}

export function move<T>(list: T[], from: number, to: number): T[] {
  if (to < 0 || to >= list.length) return list;
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

function Gallery({ field, ctx }: { field: Extract<Field, { kind: "gallery" }>; ctx: FieldContext }) {
  const rows = (ctx.values[field.name] as { asset: number; caption: string }[] | undefined) ?? [];
  const set = (next: typeof rows) => ctx.set(field.name, next);
  const id = fieldId(field.name);
  return (
    <div className="field" role="group" aria-labelledby={`${id}-label`}>
      <p id={`${id}-label`} className="font-medium">
        {field.label}
      </p>
      {field.hint ? <p className="text-sm text-fg-2">{field.hint}</p> : null}
      {rows.length ? (
        <ol className="grid gap-3">
          {rows.map((row, i) => {
            const img = ctx.images[row.asset];
            return (
              <li key={`${row.asset}-${i}`} className="content-gallery-row">
                <span className="content-image-thumb" aria-hidden="true">
                  {img?.thumb ? <img src={img.thumb} alt="" /> : null}
                </span>
                <div className="grid min-w-0 gap-2">
                  <span className="text-sm font-medium break-words">{img?.title ?? `Image ${row.asset}`}</span>
                  <label className="sr-only" htmlFor={`${id}-${i}`}>
                    Caption for image {i + 1}
                  </label>
                  <input
                    id={`${id}-${i}`}
                    className="input"
                    placeholder="Caption (optional)"
                    value={row.caption}
                    maxLength={300}
                    onChange={(e) => set(rows.map((r, j) => (j === i ? { ...r, caption: e.target.value } : r)))}
                  />
                </div>
                <div className="flex gap-1">
                  <MoveButtons index={i} count={rows.length} what={`image ${i + 1}`} onMove={(a, b) => set(move(rows, a, b))} />
                  <button type="button" className="icon-btn" onClick={() => set(rows.filter((_, j) => j !== i))}>
                    <span aria-hidden="true">×</span>
                    <span className="sr-only">Remove image {i + 1}</span>
                  </button>
                </div>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="text-sm text-fg-2">No gallery images yet.</p>
      )}
      <p>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() =>
            ctx.openPicker((c) => {
              ctx.remember(c);
              set([...rows, { asset: c.id, caption: "" }]);
            }, "Add a gallery image")
          }
        >
          Add image
        </button>
      </p>
      {ctx.errors[field.name] ? <p className="field-error">{ctx.errors[field.name]}</p> : null}
    </div>
  );
}

export function Credits({
  id,
  label,
  hint,
  rows,
  onChange,
  error,
}: {
  id: string;
  label: string;
  hint?: string;
  rows: { role: string; name: string }[];
  onChange: (rows: { role: string; name: string }[]) => void;
  error?: string;
}) {
  return (
    <div className="field" role="group" aria-labelledby={`${id}-label`}>
      <p id={`${id}-label`} className="font-medium">
        {label}
      </p>
      {hint ? <p className="text-sm text-fg-2">{hint}</p> : null}
      {rows.length ? (
        <ul className="grid gap-2">
          {rows.map((row, i) => (
            <li key={i} className="content-credit-row">
              <label className="sr-only" htmlFor={`${id}-role-${i}`}>
                Role {i + 1}
              </label>
              <input
                id={`${id}-role-${i}`}
                className="input"
                placeholder="Role"
                maxLength={80}
                value={row.role}
                onChange={(e) => onChange(rows.map((r, j) => (j === i ? { ...r, role: e.target.value } : r)))}
              />
              <label className="sr-only" htmlFor={`${id}-name-${i}`}>
                Name {i + 1}
              </label>
              <input
                id={`${id}-name-${i}`}
                className="input"
                placeholder="Name"
                maxLength={120}
                value={row.name}
                onChange={(e) => onChange(rows.map((r, j) => (j === i ? { ...r, name: e.target.value } : r)))}
              />
              <button type="button" className="icon-btn" onClick={() => onChange(rows.filter((_, j) => j !== i))}>
                <span aria-hidden="true">×</span>
                <span className="sr-only">Remove credit {i + 1}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <p>
        <button type="button" className="btn btn-secondary" onClick={() => onChange([...rows, { role: "", name: "" }])}>
          Add a credit
        </button>
      </p>
      {error ? <p className="field-error">{error}</p> : null}
    </div>
  );
}

const SOURCE_WORD: Record<string, string> = { services: "services", clients: "clients", projects: "projects", videos: "videos" };

export function FieldInput({ field, ctx }: { field: Field; ctx: FieldContext }) {
  const id = fieldId(field.name);
  const error = ctx.errors[field.name];
  const value = ctx.values[field.name];

  switch (field.kind) {
    case "text":
    case "textarea":
      return (
        <TextInput
          id={id}
          label={field.label}
          value={String(value ?? "")}
          onChange={(v) => ctx.set(field.name, v)}
          max={field.max}
          hint={field.hint}
          error={error}
          placeholder={field.kind === "text" ? field.placeholder : undefined}
          multiline={field.kind === "textarea"}
          rows={field.kind === "textarea" ? field.rows : undefined}
        />
      );
    case "number":
      return (
        <div className="field">
          <label htmlFor={id}>{field.label}</label>
          <Described id={id} hint={field.hint} error={error}>
            {(describedBy) => (
              <input
                id={id}
                type="number"
                inputMode="numeric"
                min={field.min}
                max={field.max}
                value={value === null || value === undefined ? "" : String(value)}
                onChange={(e) => ctx.set(field.name, e.target.value === "" ? null : e.target.value)}
                className="input content-number"
                aria-invalid={error ? true : undefined}
                aria-describedby={describedBy}
              />
            )}
          </Described>
        </div>
      );
    case "checkbox":
      return (
        <div className="field">
          <label className="content-check" htmlFor={id}>
            <input id={id} type="checkbox" checked={Boolean(value)} onChange={(e) => ctx.set(field.name, e.target.checked)} />
            <span>{field.label}</span>
          </label>
          {field.hint ? <p className="text-sm text-fg-2">{field.hint}</p> : null}
          {error ? <p className="field-error">{error}</p> : null}
        </div>
      );
    case "select":
      return (
        <div className="field">
          <label htmlFor={id}>{field.label}</label>
          <Described id={id} hint={field.hint} error={error}>
            {(describedBy) => (
              <select
                id={id}
                className="input"
                value={String(value ?? "")}
                onChange={(e) => ctx.set(field.name, e.target.value)}
                aria-invalid={error ? true : undefined}
                aria-describedby={describedBy}
              >
                {field.options.map(([v, label]) => (
                  <option key={v} value={v}>
                    {label}
                  </option>
                ))}
              </select>
            )}
          </Described>
        </div>
      );
    case "image":
      return (
        <ImagePick
          id={id}
          label={field.label}
          value={typeof value === "number" ? value : null}
          onChange={(v) => ctx.set(field.name, v)}
          ctx={ctx}
          hint={field.hint}
          error={error}
        />
      );
    case "relation": {
      const options = ctx.options[field.source];
      return (
        <div className="field">
          <label htmlFor={id}>{field.label}</label>
          {options === null ? (
            <OptionsMissing what={SOURCE_WORD[field.source]} />
          ) : (
            <Described id={id} hint={field.hint} error={error}>
              {(describedBy) => (
                <select
                  id={id}
                  className="input"
                  value={value === null || value === undefined ? "" : String(value)}
                  onChange={(e) => ctx.set(field.name, e.target.value ? Number(e.target.value) : null)}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={describedBy}
                >
                  <option value="">{field.none}</option>
                  {(options ?? []).map((o: Option) => (
                    <option key={o.id} value={o.id}>
                      {o.label}
                    </option>
                  ))}
                </select>
              )}
            </Described>
          )}
        </div>
      );
    }
    case "multi": {
      const options = ctx.options[field.source];
      const chosen = new Set(Array.isArray(value) ? (value as number[]) : []);
      return (
        <fieldset className="field" aria-describedby={error ? `${id}-error` : undefined}>
          <legend className="font-medium">{field.label}</legend>
          {field.hint ? <p className="text-sm text-fg-2">{field.hint}</p> : null}
          {options === null ? (
            <OptionsMissing what={SOURCE_WORD[field.source]} />
          ) : options?.length ? (
            <ul className="content-multi">
              {options.map((o) => (
                <li key={o.id}>
                  <label className="content-check">
                    <input
                      type="checkbox"
                      checked={chosen.has(o.id)}
                      onChange={(e) => {
                        const next = new Set(chosen);
                        if (e.target.checked) next.add(o.id);
                        else next.delete(o.id);
                        // Keep the list's own order.
                        ctx.set(
                          field.name,
                          options.filter((x) => next.has(x.id)).map((x) => x.id),
                        );
                      }}
                    />
                    <span>{o.label}</span>
                  </label>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-fg-2">{field.empty}</p>
          )}
          {error ? (
            <p id={`${id}-error`} className="field-error">
              {error}
            </p>
          ) : null}
        </fieldset>
      );
    }
    case "credits":
      return (
        <Credits
          id={id}
          label={field.label}
          hint={field.hint}
          rows={(value as { role: string; name: string }[] | undefined) ?? []}
          onChange={(rows) => ctx.set(field.name, rows)}
          error={error}
        />
      );
    case "gallery":
      return <Gallery field={field} ctx={ctx} />;
    case "blocks":
      // Drawn by BlocksEditor; the editor places it.
      return null;
  }
}
