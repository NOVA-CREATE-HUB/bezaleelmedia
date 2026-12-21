/*
 * Pure helpers for the site screens (homepage, menus, settings, budget
 * bands, customers) and the enquiry conversation. No server code here, so
 * the browser can use them too and they can be unit-tested.
 */

/** Field errors from a DRF reply, plus one sentence for the whole form. */
export type FormErrors = Record<string, string | undefined> & { form?: string };

function firstText(value: unknown): string | undefined {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) {
    for (const v of value) {
      const t = firstText(v);
      if (t) return t;
    }
  }
  if (value && typeof value === "object") {
    for (const v of Object.values(value)) {
      const t = firstText(v);
      if (t) return t;
    }
  }
  return undefined;
}

/**
 * Turns a failed staff API reply into messages for the form: one per field
 * the backend named, and `form` for the rest (403 sentences, non-field
 * errors, or a fallback so the person always sees something).
 */
export function apiErrors(status: number, body: unknown, fallback = "Your changes weren't saved. Please try again."): FormErrors {
  const errors: FormErrors = {};
  if (status === 403 || status === 401) {
    errors.form = firstText((body as Record<string, unknown> | null)?.detail) ?? "Your role can't make this change.";
    return errors;
  }
  if (Array.isArray(body)) {
    errors.form = firstText(body) ?? fallback;
    return errors;
  }
  if (body && typeof body === "object") {
    for (const [key, value] of Object.entries(body as Record<string, unknown>)) {
      const text = firstText(value);
      if (!text) continue;
      if (key === "non_field_errors" || key === "detail") errors.form = text;
      else errors[key] = text;
    }
  }
  if (!Object.values(errors).some(Boolean)) errors.form = fallback;
  return errors;
}

/* ---------- Menus ---------- */

export type MenuNode = {
  /** A stable key for React while editing; not sent to the API. */
  key: string;
  label: string;
  /** Link to a CMS page (its id) or to a URL; exactly one is set. */
  page: number | null;
  url: string;
  open_in_new_tab: boolean;
  children: MenuNode[];
};

export type MenuWrite = {
  label: string;
  page: number | null;
  url: string;
  open_in_new_tab: boolean;
  children: MenuWrite[];
};

let counter = 0;
export function newKey(): string {
  counter += 1;
  return `n${Date.now().toString(36)}${counter}`;
}

type MenuIn = {
  label: string;
  page: number | null;
  url: string;
  open_in_new_tab: boolean;
  children?: unknown[];
};

/**
 * The API's menu items as an editable tree (two levels, as the API allows).
 * Keys come from the position, so the server and the browser render the
 * same ids; only links added while editing get a fresh key.
 */
export function toNodes(items: MenuIn[], depth = 0, prefix = "i"): MenuNode[] {
  return items.map((item, i) => ({
    key: `${prefix}${i}`,
    label: item.label,
    page: item.page ?? null,
    url: item.url ?? "",
    open_in_new_tab: Boolean(item.open_in_new_tab),
    children: depth === 0 ? toNodes((item.children ?? []) as MenuIn[], 1, `${prefix}${i}-`) : [],
  }));
}

/** The tree in the shape PUT menus/{location}/ takes. */
export function toWrite(nodes: MenuNode[]): MenuWrite[] {
  return nodes.map((n) => ({
    label: n.label.trim(),
    page: n.page,
    url: n.page ? "" : n.url.trim(),
    open_in_new_tab: n.open_in_new_tab,
    children: toWrite(n.children),
  }));
}

/** Where an item sits: its index at the top, and in its parent's children if nested. */
export type Spot = { top: number; child?: number };

function clone(nodes: MenuNode[]): MenuNode[] {
  return nodes.map((n) => ({ ...n, children: n.children.map((c) => ({ ...c, children: [] })) }));
}

export function moveItem(nodes: MenuNode[], at: Spot, by: -1 | 1): MenuNode[] {
  const next = clone(nodes);
  const list = at.child === undefined ? next : next[at.top]?.children;
  const i = at.child === undefined ? at.top : at.child;
  if (!list || i + by < 0 || i + by >= list.length) return nodes;
  [list[i], list[i + by]] = [list[i + by], list[i]];
  return next;
}

export function removeItem(nodes: MenuNode[], at: Spot): MenuNode[] {
  const next = clone(nodes);
  if (at.child === undefined) next.splice(at.top, 1);
  else next[at.top]?.children.splice(at.child, 1);
  return next;
}

/** Nest a top-level item under the one above it. Items with their own links below can't be nested. */
export function indentItem(nodes: MenuNode[], top: number): MenuNode[] {
  if (top < 1 || !nodes[top] || nodes[top].children.length) return nodes;
  const next = clone(nodes);
  const [item] = next.splice(top, 1);
  next[top - 1].children.push({ ...item, children: [] });
  return next;
}

/** Bring a nested item back to the top level, just after its parent. */
export function outdentItem(nodes: MenuNode[], at: Required<Spot>): MenuNode[] {
  const next = clone(nodes);
  const parent = next[at.top];
  if (!parent?.children[at.child]) return nodes;
  const [item] = parent.children.splice(at.child, 1);
  next.splice(at.top + 1, 0, item);
  return next;
}

export function updateItem(nodes: MenuNode[], at: Spot, change: Partial<Omit<MenuNode, "key" | "children">>): MenuNode[] {
  const next = clone(nodes);
  const target = at.child === undefined ? next[at.top] : next[at.top]?.children[at.child];
  if (target) Object.assign(target, change);
  return next;
}

/** Problems to fix before saving, in plain words. Mirrors the API's own checks. */
export function menuProblems(nodes: MenuNode[]): string[] {
  const problems: string[] = [];
  const check = (n: MenuNode) => {
    const name = n.label.trim() || "An item with no label";
    if (!n.label.trim()) problems.push("Every link needs a label.");
    else if (n.label.trim().length > 60) problems.push(`'${name}' has a label longer than 60 characters.`);
    if (!n.page && !n.url.trim()) problems.push(`'${name}' needs a page or a web address.`);
    const url = n.url.trim();
    if (!n.page && url && !/^(\/|https?:\/\/|mailto:|tel:)/.test(url)) {
      problems.push(`'${name}': web addresses start with /, https://, mailto: or tel:.`);
    }
  };
  for (const n of nodes) {
    check(n);
    n.children.forEach(check);
  }
  return [...new Set(problems)];
}

/* ---------- Money and sizes ---------- */

const CEDIS = new Intl.NumberFormat("en-GH", { maximumFractionDigits: 2, minimumFractionDigits: 0 });

/** "GH₵ 12,500" from the API's decimal strings ("12500.00"). Empty for no amount. */
export function cedis(amount: string | number | null | undefined, currency = "GHS"): string {
  if (amount === null || amount === undefined || amount === "") return "";
  const value = Number(amount);
  if (!Number.isFinite(value)) return "";
  const symbol = currency === "GHS" ? "GH₵" : currency;
  return `${symbol} ${CEDIS.format(value)}`;
}

/** "1.2 MB", "340 KB". */
export function fileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "";
  if (bytes < 1024) return `${bytes} bytes`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** A form's amount field as the API wants it: a number string, or null when blank. */
export function amountOrNull(value: FormDataEntryValue | null): string | null {
  const text = String(value ?? "")
    .replace(/[,\s]/g, "")
    .replace(/^GH₵/i, "");
  return text === "" ? null : text;
}

/** A preview link from the API points at FRONTEND_URL; keep only the path so it opens on this site. */
export function localPreviewPath(url: string): string {
  try {
    const parsed = new URL(url);
    return `${parsed.pathname}${parsed.search}`;
  } catch {
    return url.startsWith("/") ? url : "/";
  }
}

export const QUOTE_STATUS_LABEL: Record<string, string> = {
  sent: "Waiting for the client",
  accepted: "Accepted",
  declined: "Declined",
  withdrawn: "Withdrawn",
};
