import { useCallback, useEffect, useRef, useState } from "react";
import { useFetcher } from "react-router";

import type { MediaChoice } from "~/lib/dashboard/content";
import type { PickerPage } from "~/routes/dashboard/media-picker";

/*
 * Choosing an image from the media library, in a modal dialog. One picker
 * serves the whole editor: `open(onPick)` shows it, and choosing an image
 * hands it back and closes it. Uploading happens in the Media library,
 * which opens in a new tab so the editor keeps its unsaved changes.
 */

export type OpenPicker = (onPick: (choice: MediaChoice) => void, label?: string) => void;

export function useMediaPicker() {
  const dialog = useRef<HTMLDialogElement>(null);
  const onPick = useRef<((c: MediaChoice) => void) | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  const [label, setLabel] = useState("Choose an image");
  const [openCount, setOpenCount] = useState(0);

  const open: OpenPicker = useCallback((pick, title = "Choose an image") => {
    onPick.current = pick;
    opener.current = document.activeElement as HTMLElement | null;
    setLabel(title);
    setOpenCount((n) => n + 1);
    dialog.current?.showModal();
  }, []);

  const close = useCallback(() => {
    dialog.current?.close();
  }, []);

  const picker = (
    <dialog
      ref={dialog}
      className="picker"
      aria-labelledby="picker-title"
      onClose={() => opener.current?.focus()}
      onClick={(e) => {
        // A click on the backdrop (the dialog itself, not its panel) closes it.
        if (e.target === dialog.current) close();
      }}
    >
      <PickerPanel
        key={openCount}
        title={label}
        onClose={close}
        onPick={(choice) => {
          onPick.current?.(choice);
          close();
        }}
      />
    </dialog>
  );

  return { open, picker };
}

function PickerPanel({ title, onClose, onPick }: { title: string; onClose: () => void; onPick: (c: MediaChoice) => void }) {
  const fetcher = useFetcher<PickerPage>();
  const [search, setSearch] = useState("");
  const typing = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(typing.current), []);
  const [page, setPage] = useState(1);
  const { load } = fetcher;

  useEffect(() => {
    const params = new URLSearchParams();
    if (search) params.set("search", search);
    if (page > 1) params.set("page", String(page));
    void load(`/dashboard/media/picker${params.size ? `?${params}` : ""}`);
  }, [load, search, page]);

  const result = fetcher.data;
  const loading = fetcher.state === "loading" || !result;

  return (
    <div className="picker-panel">
      <div className="flex items-start justify-between gap-4">
        <div className="grid gap-1">
          <h2 id="picker-title" className="dash-h2">
            {title}
          </h2>
          <p className="text-sm text-fg-2">
            New photos go in the{" "}
            <a href="/dashboard/media" target="_blank" rel="noopener" className="underline underline-offset-4">
              Media library<span className="sr-only"> (opens in a new tab)</span>
            </a>
            . Upload there, then search again here.
          </p>
        </div>
        <button type="button" className="btn btn-secondary" onClick={onClose}>
          Close
        </button>
      </div>

      <form
        role="search"
        className="picker-search"
        onSubmit={(e) => {
          e.preventDefault();
          clearTimeout(typing.current);
          const value = new FormData(e.currentTarget).get("picker-q");
          setPage(1);
          setSearch(String(value ?? "").trim());
        }}
      >
        <label htmlFor="picker-q" className="sr-only">
          Search images
        </label>
        <input id="picker-q" name="picker-q" type="search" className="input" placeholder="Search by title, alt text or tag"
          defaultValue={search}
          onChange={(e) => {
            const value = e.currentTarget.value.trim();
            clearTimeout(typing.current);
            typing.current = setTimeout(() => {
              setPage(1);
              setSearch(value);
            }, 300);
          }}
        />
        <button type="submit" className="btn btn-primary h-[52px] px-6">
          Search
        </button>
      </form>

      <div aria-live="polite" aria-busy={loading || undefined} className="picker-body">
        {result?.error ? <p className="dash-note">{result.error}</p> : null}
        {result && !result.error && !result.results.length ? (
          <p className="dash-empty">
            {search ? "No images match that search." : "The media library has no images yet. Upload some in the Media library first."}
          </p>
        ) : null}
        {result?.results.length ? (
          <ul className="picker-grid">
            {result.results.map((m) => (
              <li key={m.id}>
                <button type="button" className="picker-item" onClick={() => onPick(m)}>
                  <span className="picker-img">{m.thumb ? <img src={m.thumb} alt="" loading="lazy" /> : null}</span>
                  <span className="picker-name">{m.title}</span>
                  {m.missingAlt ? <span className="picker-warn">No alt text yet</span> : null}
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        {loading && !result ? <p className="dash-empty">Loading images…</p> : null}
      </div>

      {result && (page > 1 || result.hasNext) ? (
        <nav className="flex justify-between gap-3" aria-label="Image pages">
          {page > 1 ? (
            <button type="button" className="btn btn-secondary" onClick={() => setPage(page - 1)}>
              Previous
            </button>
          ) : (
            <span />
          )}
          {result.hasNext ? (
            <button type="button" className="btn btn-secondary" onClick={() => setPage(page + 1)}>
              More images
            </button>
          ) : null}
        </nav>
      ) : null}
    </div>
  );
}
