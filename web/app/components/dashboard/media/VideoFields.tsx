import type { Option } from "~/lib/dashboard/media.server";

/*
 * The fields of a video, shared by "Add a video" and a video's own page.
 * A video plays from a YouTube or Vimeo link, or from a file uploaded to the
 * library; the poster is the still shown before it plays.
 */

export type VideoValues = {
  title: string;
  url: string;
  file: number | null;
  poster: number | null;
  duration_seconds: number | null;
  is_showreel: boolean;
  is_main_showreel: boolean;
};

export const EMPTY_VIDEO: VideoValues = {
  title: "",
  url: "",
  file: null,
  poster: null,
  duration_seconds: null,
  is_showreel: false,
  is_main_showreel: false,
};

export const VIDEO_FIELDS = ["title", "url", "file", "poster", "duration_seconds", "is_showreel", "is_main_showreel"];

export function VideoFields({
  prefix,
  values,
  images,
  files,
  errors,
}: {
  prefix: string;
  values: VideoValues;
  images: Option[];
  files: Option[];
  errors: Record<string, string | undefined>;
}) {
  const id = (name: string) => `${prefix}-${name}`;
  const described = (name: string, hint?: string) => [hint, errors[name] ? id(`${name}-error`) : ""].filter(Boolean).join(" ") || undefined;
  const err = (name: string) =>
    errors[name] ? (
      <p id={id(`${name}-error`)} className="field-error">
        {errors[name]}
      </p>
    ) : null;

  return (
    <>
      <div className="field">
        <label htmlFor={id("title")}>Title</label>
        <input
          id={id("title")}
          name="title"
          required
          maxLength={200}
          defaultValue={values.title}
          className="input"
          aria-describedby={described("title")}
          aria-invalid={errors.title ? true : undefined}
        />
        {err("title")}
      </div>

      <div className="field">
        <label htmlFor={id("url")}>YouTube or Vimeo link</label>
        <input
          id={id("url")}
          name="url"
          type="url"
          inputMode="url"
          maxLength={500}
          defaultValue={values.url}
          placeholder="https://www.youtube.com/watch?v=…"
          className="input"
          aria-describedby={described("url", id("url-hint"))}
          aria-invalid={errors.url ? true : undefined}
        />
        <p id={id("url-hint")} className="text-sm text-fg-2">
          Paste the address from the browser or the Share button.
        </p>
        {err("url")}
      </div>

      <div className="media-pair">
        <div className="field">
          <label htmlFor={id("file")}>Or an uploaded video file</label>
          <select
            id={id("file")}
            name="file"
            defaultValue={values.file === null ? "" : String(values.file)}
            className="input"
            aria-describedby={described("file", id("file-hint"))}
          >
            <option value="">None, use the link</option>
            {files.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </select>
          <p id={id("file-hint")} className="text-sm text-fg-2">
            Upload MP4 or WebM files in the media library first.
          </p>
          {err("file")}
        </div>
        <div className="field">
          <label htmlFor={id("poster")}>Poster image</label>
          <select
            id={id("poster")}
            name="poster"
            defaultValue={values.poster === null ? "" : String(values.poster)}
            className="input"
            aria-describedby={described("poster", id("poster-hint"))}
          >
            <option value="">No poster</option>
            {images.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </select>
          <p id={id("poster-hint")} className="text-sm text-fg-2">
            The still shown before the video plays.
          </p>
          {err("poster")}
        </div>
      </div>

      <div className="field max-w-[16rem]">
        <label htmlFor={id("duration")}>Length in seconds (optional)</label>
        <input
          id={id("duration")}
          name="duration_seconds"
          type="number"
          min={0}
          step={1}
          inputMode="numeric"
          defaultValue={values.duration_seconds ?? ""}
          className="input"
          aria-describedby={described("duration_seconds")}
        />
        {err("duration_seconds")}
      </div>

      <fieldset className="grid gap-3">
        <legend className="sr-only">Showreel</legend>
        <label className="media-check">
          <input type="checkbox" name="is_showreel" defaultChecked={values.is_showreel} />
          <span>
            Show it on the showreel page
            <span className="block text-sm text-fg-2">Showreel videos play in the order set on the videos page.</span>
          </span>
        </label>
        <label className="media-check">
          <input type="checkbox" name="is_main_showreel" defaultChecked={values.is_main_showreel} />
          <span>
            Make it the main showreel
            <span className="block text-sm text-fg-2">The one big video at the top. Choosing this one replaces the current main showreel.</span>
          </span>
        </label>
      </fieldset>
    </>
  );
}

/** The video fields from a submitted form, as the API takes them. */
export function videoBody(form: FormData) {
  const num = (name: string) => {
    const v = String(form.get(name) ?? "").trim();
    return v ? Number(v) : null;
  };
  return {
    title: String(form.get("title") ?? "").trim(),
    url: String(form.get("url") ?? "").trim(),
    file: num("file"),
    poster: num("poster"),
    duration_seconds: num("duration_seconds"),
    is_showreel: form.get("is_showreel") === "on" || form.get("is_main_showreel") === "on",
    is_main_showreel: form.get("is_main_showreel") === "on",
  };
}
