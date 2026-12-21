import { useEffect, useRef } from "react";

import { BLOCK_LABEL, newBlock, type BlockType, type EditorBlock } from "~/lib/dashboard/content";

import { Credits, ImagePick, MoveButtons, TextInput, move, type FieldContext } from "./fields";

/*
 * The body: blocks stacked in reading order. Each block has its own
 * inputs, and buttons to move it up, down or out. Adding a block puts the
 * cursor in it.
 */

const ADDABLE: BlockType[] = ["heading", "rich_text", "image", "gallery", "video", "quote"];

export function BlocksEditor({
  name,
  label,
  hint,
  ctx,
}: {
  name: string;
  label: string;
  hint?: string;
  ctx: FieldContext;
}) {
  const stored = ctx.values[name] as EditorBlock[] | undefined;
  const blocks = stored ?? [];
  const set = (next: EditorBlock[]) => ctx.set(name, next);
  const update = (i: number, block: EditorBlock) => set(blocks.map((b, j) => (j === i ? block : b)));
  // The block just added, so its first input gets the cursor once it renders.
  const justAdded = useRef<string | null>(null);
  const list = useRef<HTMLOListElement>(null);
  const error = ctx.errors[name];

  useEffect(() => {
    if (!justAdded.current) return;
    const card = list.current?.querySelector<HTMLElement>(`[data-block="${justAdded.current}"]`);
    card?.querySelector<HTMLElement>("input, textarea, select, .block-body button")?.focus();
    justAdded.current = null;
  }, [stored]);

  return (
    <div className="grid gap-4" role="group" aria-labelledby={`f-${name}-label`}>
      <div className="grid gap-1">
        <p id={`f-${name}-label`} className="font-medium">
          {label}
        </p>
        {hint ? <p className="text-sm text-fg-2">{hint}</p> : null}
      </div>
      {error ? <p className="field-error">{error}</p> : null}

      {blocks.length ? (
        <ol ref={list} className="grid gap-3">
          {blocks.map((block, i) => {
            const what = `${BLOCK_LABEL[block.type].toLowerCase()} block ${i + 1}`;
            return (
              <li key={block.id} data-block={block.id} className="block-card">
                <div className="block-head">
                  <span className="eb">
                    {i + 1}. {BLOCK_LABEL[block.type]}
                  </span>
                  <span className="flex gap-1">
                    <MoveButtons index={i} count={blocks.length} what={what} onMove={(a, b) => set(move(blocks, a, b))} />
                    <button type="button" className="icon-btn" onClick={() => set(blocks.filter((_, j) => j !== i))}>
                      <span aria-hidden="true">×</span>
                      <span className="sr-only">Remove {what}</span>
                    </button>
                  </span>
                </div>
                <div className="block-body">
                  <BlockInputs block={block} index={i} ctx={ctx} onChange={(b) => update(i, b)} />
                </div>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="text-sm text-fg-2">Nothing here yet. Add a block to start.</p>
      )}

      <div className="block-add" role="group" aria-label="Add a block">
        <span className="text-sm text-fg-2">Add:</span>
        {ADDABLE.map((type) => (
          <button
            key={type}
            type="button"
            className="btn btn-secondary block-add-btn"
            onClick={() => {
              const block = newBlock(type);
              justAdded.current = block.id;
              set([...blocks, block]);
            }}
          >
            <span aria-hidden="true">+</span> {BLOCK_LABEL[type]}
            <span className="sr-only"> block</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function BlockInputs({
  block,
  index,
  ctx,
  onChange,
}: {
  block: EditorBlock;
  index: number;
  ctx: FieldContext;
  onChange: (b: EditorBlock) => void;
}) {
  const id = `block-${block.id}`;
  switch (block.type) {
    case "heading":
      return (
        <div className="block-heading">
          <TextInput
            id={`${id}-text`}
            label={`Heading ${index + 1}`}
            value={block.value.text}
            max={200}
            onChange={(text) => onChange({ ...block, value: { ...block.value, text } })}
          />
          <div className="field">
            <label htmlFor={`${id}-level`}>Size</label>
            <select
              id={`${id}-level`}
              className="input"
              value={block.value.level}
              onChange={(e) => onChange({ ...block, value: { ...block.value, level: Number(e.target.value) } })}
            >
              <option value={2}>Large</option>
              <option value={3}>Medium</option>
              <option value={4}>Small</option>
            </select>
          </div>
        </div>
      );
    case "rich_text":
      return (
        <TextInput
          id={`${id}-text`}
          label={`Text ${index + 1}`}
          value={block.value}
          multiline
          rows={6}
          hint="Leave a blank line between paragraphs."
          onChange={(value) => onChange({ ...block, value })}
        />
      );
    case "image":
      return (
        <div className="grid gap-3">
          <ImagePick
            id={`${id}-image`}
            label={`Image ${index + 1}`}
            value={block.value.image}
            ctx={ctx}
            onChange={(image) => onChange({ ...block, value: { ...block.value, image } })}
          />
          <TextInput
            id={`${id}-caption`}
            label="Caption"
            value={block.value.caption}
            max={300}
            onChange={(caption) => onChange({ ...block, value: { ...block.value, caption } })}
          />
        </div>
      );
    case "gallery":
      return (
        <div className="grid gap-3">
          {block.value.images.length ? (
            <ul className="block-gallery">
              {block.value.images.map((imageId, i) => {
                const img = ctx.images[imageId];
                return (
                  <li key={`${imageId}-${i}`}>
                    <span className="content-image-thumb" aria-hidden="true">
                      {img?.thumb ? <img src={img.thumb} alt="" /> : null}
                    </span>
                    <span className="min-w-0 truncate text-sm">{img?.title ?? `Image ${imageId}`}</span>
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => onChange({ ...block, value: { images: block.value.images.filter((_, j) => j !== i) } })}
                    >
                      <span aria-hidden="true">×</span>
                      <span className="sr-only">Remove gallery image {i + 1}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-sm text-fg-2">No images in this gallery yet.</p>
          )}
          <p>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() =>
                ctx.openPicker((c) => {
                  ctx.remember(c);
                  onChange({ ...block, value: { images: [...block.value.images, c.id] } });
                }, "Add to the gallery")
              }
            >
              Add image
            </button>
          </p>
        </div>
      );
    case "video": {
      const videos = ctx.options.videos;
      return (
        <div className="field">
          <label htmlFor={`${id}-video`}>Video {index + 1}</label>
          {videos === null ? (
            <p className="dash-note">Couldn't load the videos just now. Refresh the page to try again.</p>
          ) : videos?.length ? (
            <select
              id={`${id}-video`}
              className="input"
              value={block.value.video ?? ""}
              onChange={(e) => onChange({ ...block, value: { video: e.target.value ? Number(e.target.value) : null } })}
            >
              <option value="">Choose a video</option>
              {videos.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                </option>
              ))}
            </select>
          ) : (
            <p className="text-sm text-fg-2">No videos in the library yet. Add one under Videos first.</p>
          )}
        </div>
      );
    }
    case "quote":
      return (
        <div className="grid gap-3">
          <TextInput
            id={`${id}-text`}
            label={`Quote ${index + 1}`}
            value={block.value.text}
            multiline
            rows={3}
            max={1000}
            onChange={(text) => onChange({ ...block, value: { ...block.value, text } })}
          />
          <TextInput
            id={`${id}-by`}
            label="Who said it"
            value={block.value.attribution}
            max={200}
            onChange={(attribution) => onChange({ ...block, value: { ...block.value, attribution } })}
          />
        </div>
      );
    case "credits":
      return <Credits id={`${id}-credits`} label={`Credits ${index + 1}`} rows={block.value} onChange={(value) => onChange({ ...block, value })} />;
  }
}
