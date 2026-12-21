import { useEffect, useRef, useState, type ReactNode } from "react";

/*
 * Form fields shared by the booking and contact forms. Each field has a
 * visible label, an optional short description under it, and an error that
 * is announced with the field (aria-describedby) and marks it invalid.
 */

export type FieldErrors = Record<string, string | undefined>;

function describedBy(name: string, hint?: ReactNode, error?: string) {
  const ids = [hint ? `${name}-hint` : null, error ? `${name}-error` : null].filter(Boolean);
  return ids.length ? ids.join(" ") : undefined;
}

function Hint({ name, children }: { name: string; children?: ReactNode }) {
  return children ? (
    <p id={`${name}-hint`} className="fhint">
      {children}
    </p>
  ) : null;
}

export function FieldError({ name, error }: { name: string; error?: string }) {
  return error ? (
    <p id={`${name}-error`} className="ferror">
      {error}
    </p>
  ) : null;
}

type TextProps = {
  name: string;
  label: string;
  hint?: ReactNode;
  error?: string;
  defaultValue?: string;
  type?: "text" | "email" | "tel" | "date";
  required?: boolean;
  autoComplete?: string;
  inputMode?: "text" | "email" | "tel";
  placeholder?: string;
  min?: string;
  maxLength?: number;
};

export function TextField({ name, label, hint, error, type = "text", required, defaultValue, ...rest }: TextProps) {
  return (
    <div className="field">
      <label htmlFor={name}>
        {label}
        {required ? null : <span className="fopt"> (optional)</span>}
      </label>
      <Hint name={name}>{hint}</Hint>
      <input
        id={name}
        name={name}
        type={type}
        required={required}
        defaultValue={defaultValue}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(name, hint, error)}
        className="input"
        {...rest}
      />
      <FieldError name={name} error={error} />
    </div>
  );
}

/** A long answer with a live character count against the API's limits. */
export function TextArea({
  name,
  label,
  hint,
  error,
  defaultValue = "",
  min = 20,
  max = 3000,
  placeholder,
}: {
  name: string;
  label: string;
  hint?: ReactNode;
  error?: string;
  defaultValue?: string;
  min?: number;
  max?: number;
  placeholder?: string;
}) {
  const [length, setLength] = useState(defaultValue.trim().length);
  const short = length > 0 && length < min;
  return (
    <div className="field">
      <label htmlFor={name}>{label}</label>
      <Hint name={name}>{hint}</Hint>
      <textarea
        id={name}
        name={name}
        required
        minLength={min}
        maxLength={max}
        rows={6}
        defaultValue={defaultValue}
        placeholder={placeholder}
        onChange={(e) => setLength(e.target.value.trim().length)}
        aria-invalid={error ? true : undefined}
        aria-describedby={[describedBy(name, hint, error), `${name}-count`].filter(Boolean).join(" ")}
        className="input ftextarea"
      />
      <div className="flex items-start justify-between gap-4">
        <FieldError name={name} error={error} />
        <p id={`${name}-count`} className="fcount ml-auto" data-short={short ? "" : undefined}>
          {short ? `${min - length} more characters needed` : `${length} / ${max}`}
        </p>
      </div>
    </div>
  );
}

/** One choice from a few, as pills. Native radios, so it works without JS. */
export function PillChoice({
  name,
  legend,
  hint,
  error,
  options,
  defaultValue,
  required,
}: {
  name: string;
  legend: string;
  hint?: ReactNode;
  error?: string;
  options: { value: string; label: string }[];
  defaultValue?: string;
  required?: boolean;
}) {
  return (
    <fieldset className="field" aria-describedby={describedBy(name, hint, error)}>
      <legend className="flegend">{legend}</legend>
      <Hint name={name}>{hint}</Hint>
      <div className="fpills">
        {options.map((option) => (
          <label key={option.value} className="fpill">
            <input type="radio" name={name} value={option.value} defaultChecked={defaultValue === option.value} required={required} />
            <span>{option.label}</span>
          </label>
        ))}
      </div>
      <FieldError name={name} error={error} />
    </fieldset>
  );
}

export function SelectField({
  name,
  label,
  hint,
  error,
  options,
  defaultValue,
  placeholder,
  required,
}: {
  name: string;
  label: string;
  hint?: ReactNode;
  error?: string;
  options: { value: string; label: string }[];
  defaultValue?: string;
  placeholder: string;
  required?: boolean;
}) {
  return (
    <div className="field">
      <label htmlFor={name}>{label}</label>
      <Hint name={name}>{hint}</Hint>
      <div className="fselect">
        <select
          id={name}
          name={name}
          required={required}
          defaultValue={defaultValue ?? ""}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(name, hint, error)}
          className="input"
        >
          <option value="" disabled>
            {placeholder}
          </option>
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </div>
      <FieldError name={name} error={error} />
    </div>
  );
}

export function Consent({ error, defaultChecked, children }: { error?: string; defaultChecked?: boolean; children: ReactNode }) {
  return (
    <div className="grid gap-2">
      <label className="fcheck">
        <input
          type="checkbox"
          name="consent"
          value="yes"
          required
          defaultChecked={defaultChecked}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "consent-error" : undefined}
        />
        <span>{children}</span>
      </label>
      <FieldError name="consent" error={error} />
    </div>
  );
}

/** Bots fill every field; people never see this one. A filled one is dropped by the API. */
export function Honeypot() {
  return (
    <div className="fhoney" aria-hidden="true">
      <label htmlFor="website">Leave this empty</label>
      <input id="website" name="website" type="text" tabIndex={-1} autoComplete="off" />
    </div>
  );
}

/** The form-level message, focused when it appears so screen readers hear it. */
export function FormAlert({ message, trigger }: { message?: string; trigger: unknown }) {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (message) ref.current?.focus();
  }, [message, trigger]);
  return message ? (
    <p ref={ref} tabIndex={-1} role="alert" className="auth-error">
      {message}
    </p>
  ) : null;
}

/** After a successful send: the reference and what happens next. */
export function SentPanel({ reference, title, children }: { reference: string; title: string; children?: ReactNode }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    ref.current?.focus();
  }, []);
  return (
    <div className="fsent" role="status">
      <span className="fsent-mark" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="22" height="22">
          <path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
      <h2 ref={ref} tabIndex={-1} className="h3 focus:outline-none">
        {title}
      </h2>
      {reference ? (
        <p className="grid gap-1">
          <span className="eb">Your reference</span>
          <span className="font-mono text-[clamp(20px,2vw,26px)] font-medium tracking-tight" data-testid="enquiry-reference">
            {reference}
          </span>
        </p>
      ) : null}
      {children}
    </div>
  );
}
