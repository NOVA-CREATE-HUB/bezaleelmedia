import type { ReactNode } from "react";

import { HangingTiles } from "~/components/home/HangingTiles";

/** The sign-in page's layout (routes/login.tsx) for the other account pages: the form, and the tiles beside it. */
export function AuthFrame({
  id,
  title,
  intro,
  children,
}: {
  id: string;
  title: string;
  intro: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="w page-top auth-split portal-page" aria-labelledby={id}>
      <div className="auth-form">
        <header className="grid gap-2">
          <h1 id={id} className="auth-title">
            {title}
          </h1>
          <p className="text-fg-2">{intro}</p>
        </header>
        {children}
      </div>

      <aside className="auth-art" aria-hidden="true">
        <HangingTiles />
        <p className="auth-art-copy">
          <span className="h3 block">Every booking, in one place.</span>
          <span className="mt-3 block text-d-fg-2">Follow your project, read your quote and talk to the team.</span>
        </p>
      </aside>
    </section>
  );
}

/** A text field in the account forms, with its hint and error tied to it. */
export function AuthField({
  id,
  label,
  error,
  hint,
  ...input
}: {
  id: string;
  label: string;
  error?: string;
  hint?: string;
} & React.ComponentProps<"input">) {
  const described = [hint ? `${id}-hint` : "", error ? `${id}-error` : ""].filter(Boolean).join(" ") || undefined;
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} name={id} className="input" aria-invalid={error ? true : undefined} aria-describedby={described} {...input} />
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
