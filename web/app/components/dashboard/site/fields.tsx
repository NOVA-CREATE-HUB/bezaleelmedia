import { useEffect, useRef, useState, type ReactNode } from "react";

import type { FormErrors } from "~/lib/dashboard/site";

/*
 * Form pieces for the site screens: labelled fields with their error and
 * hint tied to the input, a character counter where the API has a limit,
 * a chooser for images, videos and pages, and the saved / not saved line
 * that takes focus.
 */

type Base = {
  name: string;
  label: string;
  hint?: string;
  error?: string;
  /** Prefix for ids when the same field name appears twice on a page. */
  idPrefix?: string;
};

function describedBy(id: string, hint?: string, error?: string, extra?: string) {
  return [hint ? `${id}-hint` : "", error ? `${id}-error` : "", extra ?? ""].filter(Boolean).join(" ") || undefined;
}

function Help({ id, hint, error }: { id: string; hint?: string; error?: string }) {
  return (
    <>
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

function Counter({ id, length, max }: { id: string; length: number; max: number }) {
  return (
    <p id={id} className="site-count" data-over={length > max * 0.9 || undefined}>
      {length} of {max} characters
    </p>
  );
}

export function TextField({
  name,
  label,
  hint,
  error,
  idPrefix = "",
  defaultValue,
  type = "text",
  maxLength,
  required,
  autoComplete,
  inputMode,
  min,
  step,
  count = false,
}: Base & {
  defaultValue: string;
  /** Show "12 of 70 characters" (for limits people hit, like search titles). */
  count?: boolean;
  type?: "text" | "email" | "url" | "tel" | "date" | "number";
  maxLength?: number;
  required?: boolean;
  autoComplete?: string;
  inputMode?: "text" | "decimal" | "numeric" | "tel" | "email" | "url";
  min?: string;
  step?: string;
}) {
  const id = `${idPrefix}${name}`;
  const [length, setLength] = useState(defaultValue.length);
  const counter = maxLength && count ? `${id}-count` : undefined;
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        name={name}
        type={type}
        defaultValue={defaultValue}
        maxLength={maxLength}
        required={required}
        min={min}
        step={step}
        autoComplete={autoComplete ?? "off"}
        inputMode={inputMode}
        className="input"
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error, counter)}
        onChange={counter ? (e) => setLength(e.currentTarget.value.length) : undefined}
      />
      {maxLength && counter ? <Counter id={counter} length={length} max={maxLength} /> : null}
      <Help id={id} hint={hint} error={error} />
    </div>
  );
}

export function TextArea({
  name,
  label,
  hint,
  error,
  idPrefix = "",
  defaultValue,
  maxLength,
  rows = 4,
  required,
  count = false,
}: Base & { defaultValue: string; maxLength?: number; rows?: number; required?: boolean; count?: boolean }) {
  const id = `${idPrefix}${name}`;
  const [length, setLength] = useState(defaultValue.length);
  const counter = maxLength && count ? `${id}-count` : undefined;
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <textarea
        id={id}
        name={name}
        rows={rows}
        defaultValue={defaultValue}
        maxLength={maxLength}
        required={required}
        className="input textarea"
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error, counter)}
        onChange={counter ? (e) => setLength(e.currentTarget.value.length) : undefined}
      />
      {maxLength && counter ? <Counter id={counter} length={length} max={maxLength} /> : null}
      <Help id={id} hint={hint} error={error} />
    </div>
  );
}

export function ChoiceField({
  name,
  label,
  hint,
  error,
  idPrefix = "",
  defaultValue,
  choices,
  none,
  unavailable,
}: Base & {
  defaultValue: number | null;
  choices: { id: number; label: string }[] | null;
  /** What the empty option says, e.g. "No image". */
  none: string;
  /** Shown when the list couldn't load. */
  unavailable: string;
}) {
  const id = `${idPrefix}${name}`;
  if (choices === null) {
    return (
      <div className="field">
        <p className="font-medium">{label}</p>
        <p className="dash-note">{unavailable}</p>
        {/* Keep the current choice when the list is missing. */}
        <input type="hidden" name={name} value={defaultValue === null ? "" : String(defaultValue)} />
      </div>
    );
  }
  const known = defaultValue === null || choices.some((c) => c.id === defaultValue);
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select
        id={id}
        name={name}
        defaultValue={defaultValue === null ? "" : String(defaultValue)}
        className="input"
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error)}
      >
        <option value="">{none}</option>
        {known ? null : <option value={String(defaultValue)}>The current choice (number {defaultValue})</option>}
        {choices.map((c) => (
          <option key={c.id} value={String(c.id)}>
            {c.label}
          </option>
        ))}
      </select>
      <Help id={id} hint={hint} error={error} />
    </div>
  );
}

/** "Saved." or the form's error, focused when it appears so screen readers hear it. */
export function FormStatus({
  done,
  errors,
  doneText = "Saved.",
  stamp,
}: {
  done: boolean;
  errors?: FormErrors;
  doneText?: string;
  /** Changes on every reply, so the message takes focus again. */
  stamp?: unknown;
}) {
  const saved = useRef<HTMLParagraphElement>(null);
  const failed = useRef<HTMLDivElement>(null);
  const fieldErrors = errors ? Object.entries(errors).filter(([k, v]) => k !== "form" && v) : [];
  useEffect(() => {
    if (stamp === undefined || stamp === null) return;
    (done ? saved : failed).current?.focus();
  }, [stamp, done]);
  if (done) {
    return (
      <p ref={saved} tabIndex={-1} role="status" className="dash-success">
        {doneText}
      </p>
    );
  }
  if (!errors || (!errors.form && !fieldErrors.length)) return null;
  return (
    <div ref={failed} tabIndex={-1} role="alert" className="auth-error">
      {errors.form ?? "Some details need fixing. They're marked below."}
      {errors.form && fieldErrors.length ? <span className="block">Fields that need fixing are marked below.</span> : null}
    </div>
  );
}

export function Card({
  id,
  title,
  intro,
  children,
  className = "",
}: {
  id: string;
  title: string;
  intro?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`panel grid content-start gap-4 ${className}`} aria-labelledby={id}>
      <div className="grid gap-1">
        <h2 id={id} className="dash-h2">
          {title}
        </h2>
        {intro ? <p className="text-sm text-fg-2">{intro}</p> : null}
      </div>
      {children}
    </section>
  );
}

export function PageHead({
  eyebrow,
  title,
  intro,
  children,
}: {
  eyebrow: string;
  title: string;
  intro?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className="dash-head">
      <div>
        <p className="site-kicker">{eyebrow}</p>
        <h1 className="dash-title">{title}</h1>
        {intro ? <p className="dash-head-sub">{intro}</p> : null}
      </div>
      {children ? <div className="site-head-extra">{children}</div> : null}
    </header>
  );
}
