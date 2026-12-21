import { useState } from "react";
import { Form } from "react-router";

import { cedis, newKey, type FormErrors } from "~/lib/dashboard/site";

import { FormStatus } from "./fields";

/*
 * One version of the budget bands (a price list): its name, when it starts,
 * and the bands visitors choose from on the booking form. Bands are edited
 * as rows (from, up to, optional label); a row with no label gets one made
 * from its amounts. Only one version is live at a time.
 */

export type BandRow = { key: string; id?: number; label: string; min: string; max: string; is_active: boolean };

export type BandSetView = {
  id: number;
  name: string;
  currency: string;
  effective_from: string | null;
  notes: string;
  is_active: boolean;
  enquiry_count: number;
  ranges: { id: number; label: string; min_amount: string | null; max_amount: string | null; is_active: boolean }[];
};

export type BandReply = { id: number | null; intent: string; ok: boolean; errors?: FormErrors; at: number };

const plain = (amount: string | null) => (amount === null ? "" : String(Number(amount)));

function rowsOf(set: BandSetView): BandRow[] {
  // Keys from the saved band ids, so the server and the browser agree.
  return set.ranges.map((r) => ({
    key: `band-${r.id}`,
    id: r.id,
    label: r.label,
    min: plain(r.min_amount),
    max: plain(r.max_amount),
    is_active: r.is_active,
  }));
}

export function BandSetEditor({ set, reply, busy }: { set: BandSetView; reply?: BandReply; busy: string | null }) {
  const [rows, setRows] = useState(() => rowsOf(set));
  const [copying, setCopying] = useState(false);
  const p = `set-${set.id}`;
  const mine = reply && reply.id === set.id ? reply : undefined;
  const errors = mine?.errors;
  const update = (key: string, change: Partial<BandRow>) => setRows((r) => r.map((row) => (row.key === key ? { ...row, ...change } : row)));
  const ranges = rows.map((r) => ({
    ...(r.id ? { id: r.id } : {}),
    label: r.label.trim(),
    min_amount: r.min.trim() === "" ? null : r.min.trim(),
    max_amount: r.max.trim() === "" ? null : r.max.trim(),
    is_active: r.is_active,
  }));
  const doneText: Record<string, string> = {
    save: "Saved.",
    activate: `${set.name} is now the price list on the booking form.`,
    duplicate: "Copy made. It's listed below, ready to edit.",
  };

  return (
    <section className="panel grid content-start gap-4" aria-labelledby={`${p}-title`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id={`${p}-title`} className="dash-h2 break-words">
          {set.name}
        </h2>
        <span className="status-chip" data-status={set.is_active ? "published" : "draft"}>
          {set.is_active ? "On the booking form" : "Not in use"}
        </span>
      </div>
      <p className="text-sm text-fg-2">
        {set.enquiry_count === 1 ? "1 enquiry was made with these prices." : `${set.enquiry_count} enquiries were made with these prices.`}
      </p>

      <FormStatus done={Boolean(mine?.ok)} errors={errors} stamp={mine?.at} doneText={doneText[mine?.intent ?? "save"] ?? "Saved."} />

      <Form method="post" className="grid gap-4">
        <input type="hidden" name="id" value={set.id} />
        <input type="hidden" name="ranges" value={JSON.stringify(ranges)} />
        <div className="site-pair">
          <div className="field">
            <label htmlFor={`${p}-name`}>Version name</label>
            <input id={`${p}-name`} name="name" className="input" defaultValue={set.name} maxLength={80} required />
            {errors?.name ? <p className="field-error">{errors.name}</p> : null}
          </div>
          <div className="field">
            <label htmlFor={`${p}-from`}>Starts on</label>
            <input id={`${p}-from`} name="effective_from" type="date" className="input" defaultValue={set.effective_from ?? ""} />
          </div>
        </div>
        <div className="field">
          <label htmlFor={`${p}-notes`}>Notes for the team</label>
          <textarea id={`${p}-notes`} name="notes" rows={2} className="input textarea" defaultValue={set.notes} />
        </div>

        <fieldset className="grid gap-3">
          <legend className="eb mb-2">Bands ({set.currency === "GHS" ? "Ghana cedis" : set.currency})</legend>
          {rows.length ? (
            <ol className="band-list">
              {rows.map((row, i) => {
                const rp = `${p}-${row.key}`;
                const preview =
                  row.label.trim() ||
                  (row.min && row.max
                    ? `${cedis(row.min)} to ${cedis(row.max).replace("GH₵ ", "")}`
                    : row.max
                      ? `Under ${cedis(row.max)}`
                      : row.min
                        ? `Over ${cedis(row.min)}`
                        : "Not sure yet");
                return (
                  <li key={row.key} className="band-row" data-off={!row.is_active || undefined}>
                    <div className="band-fields">
                      <div className="field">
                        <label htmlFor={`${rp}-min`}>From (GH₵)</label>
                        <input
                          id={`${rp}-min`}
                          className="input"
                          inputMode="decimal"
                          value={row.min}
                          onChange={(e) => update(row.key, { min: e.currentTarget.value.replace(/[^\d.]/g, "") })}
                        />
                      </div>
                      <div className="field">
                        <label htmlFor={`${rp}-max`}>Up to (GH₵)</label>
                        <input
                          id={`${rp}-max`}
                          className="input"
                          inputMode="decimal"
                          value={row.max}
                          onChange={(e) => update(row.key, { max: e.currentTarget.value.replace(/[^\d.]/g, "") })}
                        />
                      </div>
                      <div className="field band-label">
                        <label htmlFor={`${rp}-label`}>Label (optional)</label>
                        <input
                          id={`${rp}-label`}
                          className="input"
                          value={row.label}
                          maxLength={80}
                          aria-describedby={`${rp}-preview`}
                          onChange={(e) => update(row.key, { label: e.currentTarget.value })}
                        />
                        <p id={`${rp}-preview`} className="text-sm text-fg-2">
                          Visitors see: {preview}
                        </p>
                      </div>
                    </div>
                    <div className="band-actions">
                      <label className="site-check">
                        <input type="checkbox" checked={row.is_active} onChange={(e) => update(row.key, { is_active: e.currentTarget.checked })} />
                        <span>Offered</span>
                      </label>
                      <button
                        type="button"
                        className="btn btn-ghost site-btn-sm site-danger"
                        aria-label={`Remove band ${i + 1}`}
                        onClick={() => setRows((r) => r.filter((x) => x.key !== row.key))}
                      >
                        Remove
                      </button>
                    </div>
                  </li>
                );
              })}
            </ol>
          ) : (
            <p className="dash-empty">No bands yet. Add the first one.</p>
          )}
          <p className="text-sm text-fg-2">
            Leave "From" empty for an "Under" band, or "Up to" empty for an "Over" band. Bands already used by an enquiry are switched off instead of removed.
          </p>
          <p>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setRows((r) => [...r, { key: newKey(), label: "", min: "", max: "", is_active: true }])}
            >
              Add a band
            </button>
          </p>
        </fieldset>

        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" name="intent" value="save" className="btn btn-ink" disabled={busy !== null}>
            {busy === `save-${set.id}` ? "Saving…" : "Save"}
          </button>
          {!set.is_active ? (
            <button type="submit" name="intent" value="activate" className="btn btn-lime" disabled={busy !== null}>
              {busy === `activate-${set.id}` ? "Switching…" : "Use on the booking form"}
            </button>
          ) : null}
        </div>
      </Form>

      <div className="site-subactions">
        {copying ? (
          <Form method="post" className="flex flex-wrap items-end gap-3">
            <input type="hidden" name="id" value={set.id} />
            <div className="field min-w-[min(100%,16rem)]">
              <label htmlFor={`${p}-copy`}>Name for the copy</label>
              <input id={`${p}-copy`} name="name" className="input" defaultValue={`${set.name} (copy)`} maxLength={80} required />
            </div>
            <button type="submit" name="intent" value="duplicate" className="btn btn-ink" disabled={busy !== null}>
              {busy === `duplicate-${set.id}` ? "Copying…" : "Make the copy"}
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setCopying(false)}>
              Cancel
            </button>
          </Form>
        ) : (
          <button type="button" className="btn btn-ghost" onClick={() => setCopying(true)}>
            Copy to a new version
          </button>
        )}
        {!set.is_active && set.enquiry_count === 0 ? (
          <Form
            method="post"
            onSubmit={(e) => {
              if (!window.confirm(`Delete "${set.name}"? This can't be undone.`)) e.preventDefault();
            }}
          >
            <input type="hidden" name="id" value={set.id} />
            <button type="submit" name="intent" value="delete" className="btn btn-ghost site-danger" disabled={busy !== null}>
              Delete this version
            </button>
          </Form>
        ) : null}
      </div>
    </section>
  );
}
