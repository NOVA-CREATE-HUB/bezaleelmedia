/*
 * The content types staff edit in the dashboard, and what each one's editor
 * shows. One definition per type drives the list, the editor's fields and
 * the workflow bar, so adding a field is one line here (plus the backend's
 * serializer, which decides what is accepted).
 *
 * Shapes follow the backend's editable serializers (dashboard-api.md §4):
 * relations are IDs, the body is stored blocks, `seo` is {title,
 * description, share_image}. Safe for the browser: no server code here.
 */

export const CONTENT_TYPES = ["projects", "services", "pages", "posts", "testimonials", "clients"] as const;
export type ContentType = (typeof CONTENT_TYPES)[number];

export function isContentType(value: unknown): value is ContentType {
  return (CONTENT_TYPES as readonly string[]).includes(String(value));
}

/** Lists the editor loads to fill its pickers. */
export type OptionSource = "services" | "clients" | "projects" | "videos";

export type Field =
  | { kind: "text"; name: string; label: string; max?: number; hint?: string; placeholder?: string }
  | { kind: "textarea"; name: string; label: string; max?: number; rows?: number; hint?: string }
  | { kind: "number"; name: string; label: string; min?: number; max?: number; hint?: string }
  | { kind: "checkbox"; name: string; label: string; hint?: string }
  | { kind: "select"; name: string; label: string; options: [string, string][]; hint?: string }
  | { kind: "image"; name: string; label: string; hint?: string }
  | { kind: "relation"; name: string; label: string; source: "clients" | "projects"; none: string; hint?: string }
  | { kind: "multi"; name: string; label: string; source: "services" | "videos"; hint?: string; empty: string }
  | { kind: "blocks"; name: string; label: string; hint?: string }
  | { kind: "credits"; name: string; label: string; hint?: string }
  | { kind: "gallery"; name: string; label: string; hint?: string };

/** Where a field sits: the main column, or the side column beside it. */
export type FieldGroup = { title: string; side?: boolean; fields: Field[] };

export type TypeDef = {
  type: ContentType;
  /** One item, in a sentence: "project". */
  noun: string;
  /** "Project", "Projects". */
  label: string;
  plural: string;
  /** Clients have no review step: saving is enough. */
  workflow: boolean;
  /** Has a public page, so the editor offers a preview. */
  preview: boolean;
  seo: boolean;
  intro: string;
  empty: string;
  /** The field that names an item in lists and headings. */
  nameField: "title" | "author_name" | "name";
  groups: FieldGroup[];
};

const FEATURED: Field[] = [
  { kind: "checkbox", name: "is_featured", label: "Feature on the homepage" },
  {
    kind: "number",
    name: "featured_order",
    label: "Featured position",
    min: 0,
    hint: "Lower numbers come first among featured items.",
  },
];

const SLUG: Field = {
  kind: "text",
  name: "slug",
  label: "Web address name",
  max: 180,
  hint: "Used in the page address. Leave it empty and one is made from the title.",
};

const BODY: Field = {
  kind: "blocks",
  name: "body",
  label: "Body",
  hint: "Stack headings, text, images, videos and quotes in the order visitors should read them.",
};

export const TYPES: Record<ContentType, TypeDef> = {
  projects: {
    type: "projects",
    noun: "project",
    label: "Project",
    plural: "Projects",
    workflow: true,
    preview: true,
    seo: true,
    intro: "Case studies shown in the portfolio. Drafts stay private until a Publisher puts them live.",
    empty: "No projects yet: add your first case study.",
    nameField: "title",
    groups: [
      {
        title: "About the project",
        fields: [
          { kind: "text", name: "title", label: "Title", max: 160 },
          SLUG,
          {
            kind: "textarea",
            name: "summary",
            label: "Summary",
            max: 600,
            rows: 4,
            hint: "Two or three sentences for the portfolio card and the top of the page.",
          },
          { kind: "text", name: "location", label: "Location", max: 150, placeholder: "Kumasi, Ghana" },
          { kind: "number", name: "year", label: "Year", min: 1990, max: 2100 },
          {
            kind: "select",
            name: "medium",
            label: "Medium",
            options: [
              ["mixed", "Photo and video"],
              ["photo", "Photo"],
              ["video", "Video"],
            ],
          },
        ],
      },
      { title: "Story", fields: [BODY] },
      {
        title: "Gallery",
        fields: [
          {
            kind: "gallery",
            name: "gallery",
            label: "Gallery images",
            hint: "Shown as a gallery on the project page, in this order.",
          },
        ],
      },
      {
        title: "Credits",
        fields: [{ kind: "credits", name: "credits", label: "Who worked on it", hint: "For example Director: Kojo Asante." }],
      },
      {
        title: "Cover",
        side: true,
        fields: [
          {
            kind: "image",
            name: "cover",
            label: "Cover image",
            hint: "Needed before it can go live, with alt text.",
          },
        ],
      },
      {
        title: "Client and services",
        side: true,
        fields: [
          { kind: "relation", name: "client", label: "Client", source: "clients", none: "No client" },
          {
            kind: "text",
            name: "client_name_override",
            label: "Show a different client name",
            max: 150,
            hint: "Optional. Shown instead of the client's name.",
          },
          {
            kind: "multi",
            name: "services",
            label: "Services",
            source: "services",
            hint: "Choose at least one before it can go live.",
            empty: "No services yet. Add one under Services first.",
          },
          {
            kind: "multi",
            name: "videos",
            label: "Videos",
            source: "videos",
            empty: "No videos in the library yet.",
          },
        ],
      },
      { title: "Homepage", side: true, fields: FEATURED },
    ],
  },
  services: {
    type: "services",
    noun: "service",
    label: "Service",
    plural: "Services",
    workflow: true,
    preview: true,
    seo: true,
    intro: "What Bezaleel offers, each with its own page. Drafts stay private until a Publisher puts them live.",
    empty: "No services yet: add the first thing Bezaleel offers.",
    nameField: "title",
    groups: [
      {
        title: "About the service",
        fields: [
          { kind: "text", name: "title", label: "Title", max: 120 },
          SLUG,
          {
            kind: "textarea",
            name: "summary",
            label: "Summary",
            max: 300,
            rows: 3,
            hint: "One or two sentences for the service card.",
          },
        ],
      },
      { title: "Page content", fields: [BODY] },
      {
        title: "Cover",
        side: true,
        fields: [{ kind: "image", name: "cover", label: "Cover image", hint: "Needed before it can go live." }],
      },
      {
        title: "Order and homepage",
        side: true,
        fields: [
          { kind: "number", name: "order", label: "Position in the list", min: 0, hint: "Lower numbers come first." },
          ...FEATURED,
        ],
      },
    ],
  },
  pages: {
    type: "pages",
    noun: "page",
    label: "Page",
    plural: "Pages",
    workflow: true,
    preview: true,
    seo: true,
    intro: "Pages such as About. Drafts stay private until a Publisher puts them live.",
    empty: "No pages yet: add one, for example About.",
    nameField: "title",
    groups: [
      {
        title: "About the page",
        fields: [
          { kind: "text", name: "title", label: "Title", max: 160 },
          {
            kind: "text",
            name: "path",
            label: "Web address",
            max: 200,
            placeholder: "/about",
            hint: "Where the page lives on the site, for example /about.",
          },
          { kind: "textarea", name: "intro", label: "Introduction", max: 600, rows: 3 },
        ],
      },
      { title: "Page content", fields: [BODY] },
      {
        title: "Menus",
        side: true,
        fields: [{ kind: "checkbox", name: "show_in_menus", label: "Can be added to menus" }],
      },
    ],
  },
  posts: {
    type: "posts",
    noun: "post",
    label: "Post",
    plural: "Journal posts",
    workflow: true,
    preview: true,
    seo: true,
    intro: "Stories, tips and studio news for the journal. Drafts stay private until a Publisher puts them live.",
    empty: "No journal posts yet: write the first story from the studio.",
    nameField: "title",
    groups: [
      {
        title: "About the post",
        fields: [
          { kind: "text", name: "title", label: "Title", max: 160 },
          SLUG,
          {
            kind: "textarea",
            name: "excerpt",
            label: "Excerpt",
            max: 300,
            rows: 3,
            hint: "One or two sentences for the journal list and the top of the post. Needed before it can go live.",
          },
          {
            kind: "select",
            name: "category",
            label: "Category",
            options: [
              ["news", "Studio news"],
              ["behind_the_scenes", "Behind the scenes"],
              ["guides", "Guides and tips"],
              ["case_study", "Case study"],
            ],
          },
          {
            kind: "text",
            name: "tags",
            label: "Tags",
            max: 200,
            placeholder: "weddings, kente, lighting",
            hint: "Separate tags with commas.",
          },
        ],
      },
      { title: "Article", fields: [{ ...BODY, hint: `${BODY.hint} Needed before it can go live.` }] },
      {
        title: "Cover",
        side: true,
        fields: [{ kind: "image", name: "cover", label: "Cover image", hint: "Needed before it can go live, with alt text." }],
      },
      {
        title: "Byline",
        side: true,
        fields: [
          {
            kind: "text",
            name: "author_name",
            label: "Shown as written by",
            max: 120,
            hint: "Optional. Left empty, the name of the person who created the post is shown.",
          },
        ],
      },
      {
        title: "Services",
        side: true,
        fields: [
          {
            kind: "multi",
            name: "services",
            label: "Related services",
            source: "services",
            hint: "Optional. The post links to these services.",
            empty: "No services yet. Add one under Services first.",
          },
        ],
      },
    ],
  },
  testimonials: {
    type: "testimonials",
    noun: "testimonial",
    label: "Testimonial",
    plural: "Testimonials",
    workflow: true,
    preview: false,
    seo: false,
    intro: "What clients say about the work. Reviews sent by customers arrive here for checking too.",
    empty: "No testimonials yet: add what a happy client said.",
    nameField: "author_name",
    groups: [
      {
        title: "What they said",
        fields: [
          { kind: "textarea", name: "quote", label: "Quote", max: 1200, rows: 5 },
          { kind: "text", name: "author_name", label: "Who said it", max: 120 },
          { kind: "text", name: "author_role", label: "Their role", max: 120, placeholder: "Bride, Marketing Director" },
          { kind: "text", name: "company", label: "Company", max: 150 },
        ],
      },
      {
        title: "Photo",
        side: true,
        fields: [{ kind: "image", name: "photo", label: "Photo of the person", hint: "Optional." }],
      },
      {
        title: "Linked work",
        side: true,
        fields: [
          { kind: "relation", name: "client", label: "Client", source: "clients", none: "No client" },
          { kind: "relation", name: "project", label: "Project", source: "projects", none: "No project" },
        ],
      },
      {
        title: "Order and homepage",
        side: true,
        fields: [
          { kind: "checkbox", name: "is_featured", label: "Feature on the homepage" },
          { kind: "number", name: "order", label: "Position in the list", min: 0, hint: "Lower numbers come first." },
        ],
      },
    ],
  },
  clients: {
    type: "clients",
    noun: "client",
    label: "Client",
    plural: "Clients",
    workflow: false,
    preview: false,
    seo: false,
    intro: "Organisations Bezaleel has worked with. Their logos appear in the clients strip.",
    empty: "No clients yet: add the first organisation you worked with.",
    nameField: "name",
    groups: [
      {
        title: "About the client",
        fields: [
          { kind: "text", name: "name", label: "Name", max: 150 },
          { kind: "text", name: "sector", label: "Sector", max: 100, placeholder: "Banking, Events, Government" },
          { kind: "text", name: "website", label: "Website", max: 200, placeholder: "https://" },
        ],
      },
      {
        title: "Logo",
        side: true,
        fields: [
          { kind: "image", name: "logo", label: "Logo" },
          { kind: "checkbox", name: "show_logo", label: "Show in the clients strip" },
        ],
      },
      {
        title: "Order",
        side: true,
        fields: [{ kind: "number", name: "order", label: "Position in the list", min: 0, hint: "Lower numbers come first." }],
      },
    ],
  },
};

export function fieldsOf(def: TypeDef): Field[] {
  return def.groups.flatMap((g) => g.fields);
}

/** The pickers a type's editor needs filled. */
export function sourcesOf(def: TypeDef): OptionSource[] {
  const found = new Set<OptionSource>();
  for (const f of fieldsOf(def)) {
    if (f.kind === "relation" || f.kind === "multi") found.add(f.source);
    // A body can hold video blocks.
    if (f.kind === "blocks") found.add("videos");
  }
  return [...found];
}

export const STATUS_TABS = [
  ["", "All"],
  ["draft", "Drafts"],
  ["in_review", "In review"],
  ["published", "Published"],
] as const;

export const STATUS_LABEL: Record<string, string> = {
  draft: "Draft",
  in_review: "In review",
  published: "Published",
};

export const LIST_PAGE_SIZE = 20;

/** What an image looks like in the editor and the picker. */
export type MediaChoice = { id: number; title: string; alt: string; thumb: string | null; missingAlt: boolean };

export type Option = { id: number; label: string };

/** Blocks as the editor holds them. Rich text is plain text with blank lines between paragraphs. */
export type EditorBlock =
  | { id: string; type: "heading"; value: { text: string; level: number } }
  | { id: string; type: "rich_text"; value: string }
  | { id: string; type: "image"; value: { image: number | null; caption: string } }
  | { id: string; type: "gallery"; value: { images: number[] } }
  | { id: string; type: "video"; value: { video: number | null } }
  | { id: string; type: "quote"; value: { text: string; attribution: string } }
  | { id: string; type: "credits"; value: { role: string; name: string }[] };

export type BlockType = EditorBlock["type"];

export const BLOCK_LABEL: Record<BlockType, string> = {
  heading: "Heading",
  rich_text: "Text",
  image: "Image",
  gallery: "Gallery",
  video: "Video",
  quote: "Quote",
  credits: "Credits",
};

let counter = 0;
function blockId(): string {
  counter += 1;
  return `b${Date.now().toString(36)}${counter}`;
}

export function newBlock(type: BlockType): EditorBlock {
  const id = blockId();
  switch (type) {
    case "heading":
      return { id, type, value: { text: "", level: 2 } };
    case "rich_text":
      return { id, type, value: "" };
    case "image":
      return { id, type, value: { image: null, caption: "" } };
    case "gallery":
      return { id, type, value: { images: [] } };
    case "video":
      return { id, type, value: { video: null } };
    case "quote":
      return { id, type, value: { text: "", attribution: "" } };
    case "credits":
      return { id, type, value: [{ role: "", name: "" }] };
  }
}

const BLOCK_START = /^<(ul|ol|h2|h3|h4|blockquote)\b/i;

/** Stored rich text (simple HTML) to what an editor types: blank lines between paragraphs. */
export function htmlToText(html: string): string {
  return html
    .replace(/\r\n?/g, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>\s*<p[^>]*>/gi, "\n\n")
    .replace(/<\/?p(\s[^>]*)?>/gi, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * What an editor typed back to HTML: each paragraph in <p>, single line
 * breaks as <br>. Lists and headings written as HTML are left alone. The
 * backend cleans the HTML again (nh3), so nothing unsafe gets stored.
 */
export function textToHtml(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => (BLOCK_START.test(p) ? p : `<p>${p.replace(/\n/g, "<br>")}</p>`))
    .join("\n");
}

/** Stored blocks to the editor's blocks. Unknown types are dropped (the backend rejects them anyway). */
export function toEditorBlocks(stored: unknown): EditorBlock[] {
  if (!Array.isArray(stored)) return [];
  const out: EditorBlock[] = [];
  for (const raw of stored) {
    if (!raw || typeof raw !== "object") continue;
    const b = raw as { id?: unknown; type?: unknown; value?: unknown };
    const id = String(b.id ?? "") || blockId();
    const v = (b.value && typeof b.value === "object" ? b.value : {}) as Record<string, unknown>;
    switch (b.type) {
      case "heading":
        out.push({ id, type: "heading", value: { text: String(v.text ?? ""), level: Number(v.level) || 2 } });
        break;
      case "rich_text":
        out.push({ id, type: "rich_text", value: htmlToText(typeof b.value === "string" ? b.value : "") });
        break;
      case "image":
        out.push({
          id,
          type: "image",
          value: { image: typeof v.image === "number" ? v.image : null, caption: String(v.caption ?? "") },
        });
        break;
      case "gallery":
        out.push({
          id,
          type: "gallery",
          value: { images: Array.isArray(v.images) ? v.images.filter((x): x is number => typeof x === "number") : [] },
        });
        break;
      case "video":
        out.push({ id, type: "video", value: { video: typeof v.video === "number" ? v.video : null } });
        break;
      case "quote":
        out.push({ id, type: "quote", value: { text: String(v.text ?? ""), attribution: String(v.attribution ?? "") } });
        break;
      case "credits":
        out.push({
          id,
          type: "credits",
          value: Array.isArray(b.value)
            ? (b.value as Record<string, unknown>[]).map((c) => ({ role: String(c?.role ?? ""), name: String(c?.name ?? "") }))
            : [],
        });
        break;
    }
  }
  return out;
}

/** The editor's blocks back to the stored shape. Empty text blocks are dropped rather than refused. */
export function fromEditorBlocks(blocks: EditorBlock[]): unknown[] {
  const out: unknown[] = [];
  for (const b of blocks) {
    switch (b.type) {
      case "rich_text": {
        const html = textToHtml(b.value);
        if (html) out.push({ id: b.id, type: b.type, value: html });
        break;
      }
      case "heading":
      case "quote":
        if (b.value.text.trim()) out.push(b);
        break;
      case "credits": {
        const rows = b.value.filter((c) => c.role.trim() || c.name.trim());
        if (rows.length) out.push({ ...b, value: rows });
        break;
      }
      default:
        // Images, galleries and videos go as they are: an unchosen one gets
        // the backend's own message ("Block 2: choose an image.").
        out.push(b);
    }
  }
  return out;
}

/** Image IDs an item refers to, so the editor can show their thumbnails. */
export function imageIdsIn(def: TypeDef, values: Record<string, unknown>): number[] {
  const ids = new Set<number>();
  const add = (v: unknown) => {
    if (typeof v === "number" && v > 0) ids.add(v);
  };
  for (const f of fieldsOf(def)) {
    const v = values[f.name];
    if (f.kind === "image") add(v);
    if (f.kind === "gallery" && Array.isArray(v)) for (const g of v) add((g as { asset?: unknown })?.asset);
    if (f.kind === "blocks" && Array.isArray(v)) {
      for (const b of v as EditorBlock[]) {
        if (b.type === "image") add(b.value.image);
        if (b.type === "gallery") b.value.images.forEach(add);
      }
    }
  }
  const seo = values.seo as { share_image?: unknown } | undefined;
  add(seo?.share_image);
  return [...ids];
}

/** The name an item goes by in lists and headings. */
export function itemName(def: TypeDef, row: Record<string, unknown>): string {
  const name = String(row[def.nameField] ?? "").trim();
  if (name) return def.type === "testimonials" ? `Testimonial from ${name}` : name;
  return `Untitled ${def.noun}`;
}

/** The values a new item starts with. */
export function blankValues(def: TypeDef): Record<string, unknown> {
  const values: Record<string, unknown> = {};
  for (const f of fieldsOf(def)) {
    switch (f.kind) {
      case "text":
      case "textarea":
        values[f.name] = "";
        break;
      case "number":
        values[f.name] = f.name === "year" ? null : 0;
        break;
      case "checkbox":
        values[f.name] = f.name === "show_logo" || f.name === "show_in_menus";
        break;
      case "select":
        values[f.name] = f.options[0]?.[0] ?? "";
        break;
      case "image":
      case "relation":
        values[f.name] = null;
        break;
      case "multi":
      case "blocks":
      case "credits":
      case "gallery":
        values[f.name] = [];
        break;
    }
  }
  if (def.seo) values.seo = { title: "", description: "", share_image: null };
  return values;
}

/** The editor's starting values from the API's editable shape. */
export function editorValues(def: TypeDef, item: Record<string, unknown>): Record<string, unknown> {
  const values = blankValues(def);
  for (const f of fieldsOf(def)) {
    const v = item[f.name];
    if (v === undefined) continue;
    if (f.kind === "blocks") values[f.name] = toEditorBlocks(v);
    else if (f.kind === "text" || f.kind === "textarea") values[f.name] = v === null ? "" : String(v);
    else values[f.name] = v;
  }
  if (def.seo) {
    const seo = (item.seo ?? {}) as Record<string, unknown>;
    values.seo = {
      title: String(seo.title ?? ""),
      description: String(seo.description ?? ""),
      share_image: typeof seo.share_image === "number" ? seo.share_image : null,
    };
  }
  return values;
}

const int = (v: unknown, fallback: number | null): number | null => {
  if (v === "" || v === null || v === undefined) return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? Math.trunc(n) : fallback;
};

const ids = (v: unknown): number[] => (Array.isArray(v) ? v.map(Number).filter((n) => Number.isInteger(n) && n > 0) : []);

/**
 * What the editor sends, as the backend's editable serializer takes it.
 * Only the type's own fields go; anything else in the posted JSON is ignored.
 */
export function toPayload(def: TypeDef, values: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const f of fieldsOf(def)) {
    const v = values[f.name];
    switch (f.kind) {
      case "text":
      case "textarea":
        out[f.name] = String(v ?? "").trim();
        break;
      case "number":
        out[f.name] = int(v, f.name === "year" ? null : 0);
        break;
      case "checkbox":
        out[f.name] = Boolean(v);
        break;
      case "select":
        out[f.name] = String(v ?? "");
        break;
      case "image":
      case "relation":
        out[f.name] = int(v, null);
        break;
      case "multi":
        out[f.name] = ids(v);
        break;
      case "blocks":
        out[f.name] = fromEditorBlocks(Array.isArray(v) ? (v as EditorBlock[]) : []);
        break;
      case "credits":
        out[f.name] = (Array.isArray(v) ? (v as { role?: unknown; name?: unknown }[]) : [])
          .map((c) => ({ role: String(c?.role ?? "").trim(), name: String(c?.name ?? "").trim() }))
          .filter((c) => c.role || c.name);
        break;
      case "gallery":
        out[f.name] = (Array.isArray(v) ? (v as { asset?: unknown; caption?: unknown }[]) : [])
          .map((g) => ({ asset: int(g?.asset, null), caption: String(g?.caption ?? "").trim() }))
          .filter((g) => g.asset !== null);
        break;
    }
  }
  // An empty slug means "make one from the title", which the backend does
  // only when the field is left out.
  if (out.slug === "") delete out.slug;
  if (def.seo) {
    const seo = (values.seo ?? {}) as Record<string, unknown>;
    out.seo = {
      title: String(seo.title ?? "").trim(),
      description: String(seo.description ?? "").trim(),
      share_image: int(seo.share_image, null),
    };
  }
  return out;
}

/**
 * The backend's 400 body to one message per field. Nested errors keep a
 * dotted name ("seo.title"); list errors (blocks) are joined.
 */
export function fieldErrors(body: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  const walk = (value: unknown, prefix: string) => {
    if (typeof value === "string") {
      out[prefix] = out[prefix] ? `${out[prefix]} ${value}` : value;
    } else if (Array.isArray(value)) {
      for (const v of value) walk(v, prefix);
    } else if (value && typeof value === "object") {
      for (const [k, v] of Object.entries(value)) walk(v, prefix ? `${prefix}.${k}` : k);
    }
  };
  if (body && typeof body === "object") walk(body, "");
  // Errors inside one gallery or credits row ("gallery.asset") belong to the whole field.
  for (const key of Object.keys(out)) {
    const m = /^(gallery|credits|services|videos)\./.exec(key);
    if (m) {
      out[m[1]] = out[m[1]] ? `${out[m[1]]} ${out[key]}` : out[key];
      delete out[key];
    }
  }
  return out;
}
