import { useState } from "react";
import { Form } from "react-router";

import {
  indentItem,
  menuProblems,
  moveItem,
  newKey,
  outdentItem,
  removeItem,
  toWrite,
  updateItem,
  type MenuNode,
  type Spot,
} from "~/lib/dashboard/site";

import type { FormErrors } from "~/lib/dashboard/site";
import { FormStatus } from "./fields";

/*
 * One menu as an editable list: each link has a label, goes to a page or a
 * web address, and can open in a new tab. Buttons move links up and down,
 * nest one under the link above (one level deep, as the site allows) or
 * bring it back out. Nothing is saved until "Save menu"; the whole menu is
 * sent at once.
 */

type PageChoice = { id: number; label: string };

function ItemEditor({
  node,
  at,
  pages,
  prefix,
  count,
  onChange,
}: {
  node: MenuNode;
  at: Spot;
  pages: PageChoice[] | null;
  prefix: string;
  /** How many items share this level, to know which moves make sense. */
  count: number;
  onChange: (next: (nodes: MenuNode[]) => MenuNode[]) => void;
}) {
  const id = `${prefix}-${node.key}`;
  const index = at.child ?? at.top;
  const nested = at.child !== undefined;
  const mode = node.page ? "page" : "url";
  const name = node.label.trim() || "this link";

  return (
    <div className="menu-item" data-nested={nested || undefined}>
      <div className="menu-fields">
        <div className="field">
          <label htmlFor={`${id}-label`}>Label</label>
          <input
            id={`${id}-label`}
            className="input"
            value={node.label}
            maxLength={60}
            onChange={(e) => {
              const label = e.currentTarget.value;
              onChange((nodes) => updateItem(nodes, at, { label }));
            }}
          />
        </div>
        <div className="field">
          <label htmlFor={`${id}-mode`}>Goes to</label>
          <select
            id={`${id}-mode`}
            className="input"
            value={mode}
            onChange={(e) => {
              const toPage = e.currentTarget.value === "page";
              onChange((nodes) =>
                updateItem(nodes, at, toPage ? { page: pages?.[0]?.id ?? null } : { page: null }),
              );
            }}
          >
            <option value="url">A web address</option>
            {pages?.length ? <option value="page">A page from Pages</option> : null}
          </select>
        </div>
        {mode === "page" && pages ? (
          <div className="field">
            <label htmlFor={`${id}-page`}>Page</label>
            <select
              id={`${id}-page`}
              className="input"
              value={String(node.page ?? "")}
              onChange={(e) => {
                const page = Number(e.currentTarget.value);
                onChange((nodes) => updateItem(nodes, at, { page }));
              }}
            >
              {pages.map((p) => (
                <option key={p.id} value={String(p.id)}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <div className="field">
            <label htmlFor={`${id}-url`}>Web address</label>
            <input
              id={`${id}-url`}
              className="input"
              value={node.url}
              maxLength={500}
              placeholder="/portfolio"
              aria-describedby={`${id}-url-hint`}
              onChange={(e) => {
                const url = e.currentTarget.value;
                onChange((nodes) => updateItem(nodes, at, { url }));
              }}
            />
            <p id={`${id}-url-hint`} className="text-sm text-fg-2">
              A page on this site starts with /. Other sites start with https://.
            </p>
          </div>
        )}
        <label className="site-check">
          <input
            type="checkbox"
            checked={node.open_in_new_tab}
            onChange={(e) => {
              const open = e.currentTarget.checked;
              onChange((nodes) => updateItem(nodes, at, { open_in_new_tab: open }));
            }}
          />
          <span>Open in a new tab</span>
        </label>
      </div>
      <div className="menu-actions" role="group" aria-label={`Arrange ${name}`}>
        <button type="button" className="btn btn-ghost site-btn-sm" disabled={index === 0} aria-label={`Up: move ${name} up`} onClick={() => onChange((n) => moveItem(n, at, -1))}>
          Up
        </button>
        <button
          type="button"
          className="btn btn-ghost site-btn-sm"
          disabled={index === count - 1}
          aria-label={`Down: move ${name} down`}
          onClick={() => onChange((n) => moveItem(n, at, 1))}
        >
          Down
        </button>
        {nested ? (
          <button
            type="button"
            className="btn btn-ghost site-btn-sm"
            aria-label={`Move out: bring ${name} back to the top level`}
            onClick={() => onChange((n) => outdentItem(n, { top: at.top, child: at.child as number }))}
          >
            Move out
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-ghost site-btn-sm"
            disabled={index === 0 || node.children.length > 0}
            aria-label={`Nest: put ${name} under the link above`}
            onClick={() => onChange((n) => indentItem(n, at.top))}
          >
            Nest
          </button>
        )}
        <button type="button" className="btn btn-ghost site-btn-sm site-danger" aria-label={`Remove ${name}`} onClick={() => onChange((n) => removeItem(n, at))}>
          Remove
        </button>
      </div>
    </div>
  );
}

export function MenuEditor({
  location,
  name,
  initial,
  pages,
  reply,
  busy,
}: {
  location: string;
  name: string;
  initial: MenuNode[];
  pages: PageChoice[] | null;
  reply?: { ok: boolean; errors?: FormErrors; at: number };
  busy: boolean;
}) {
  const [nodes, setNodes] = useState(initial);
  const [tried, setTried] = useState(false);
  const problems = menuProblems(nodes);
  const change = (next: (n: MenuNode[]) => MenuNode[]) => setNodes((current) => next(current));
  const headingId = `menu-${location}`;

  return (
    <section className="panel grid content-start gap-4" aria-labelledby={headingId}>
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 id={headingId} className="dash-h2">
          {name}
        </h2>
        <span className="eb">
          {nodes.length} {nodes.length === 1 ? "link" : "links"}
        </span>
      </div>

      <FormStatus done={Boolean(reply?.ok)} errors={reply?.errors} stamp={reply?.at} doneText={`${name} saved. The website uses it now.`} />

      {nodes.length ? (
        <ol className="menu-list">
          {nodes.map((node, top) => (
            <li key={node.key}>
              <ItemEditor node={node} at={{ top }} pages={pages} prefix={location} count={nodes.length} onChange={change} />
              {node.children.length ? (
                <ol className="menu-list menu-children" aria-label={`Links under ${node.label.trim() || "this link"}`}>
                  {node.children.map((child, i) => (
                    <li key={child.key}>
                      <ItemEditor
                        node={child}
                        at={{ top, child: i }}
                        pages={pages}
                        prefix={location}
                        count={node.children.length}
                        onChange={change}
                      />
                    </li>
                  ))}
                </ol>
              ) : null}
            </li>
          ))}
        </ol>
      ) : (
        <p className="dash-empty">This menu has no links yet. Add the first one below.</p>
      )}

      {tried && problems.length ? (
        <div role="alert" className="auth-error">
          <p>Fix these before saving:</p>
          <ul className="list-disc pl-5">
            {problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <Form
        method="post"
        className="flex flex-wrap items-center gap-3"
        onSubmit={(e) => {
          setTried(true);
          if (problems.length) e.preventDefault();
        }}
      >
        <input type="hidden" name="location" value={location} />
        <input type="hidden" name="tree" value={JSON.stringify(toWrite(nodes))} />
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() =>
            setNodes((n) => [...n, { key: newKey(), label: "", page: null, url: "", open_in_new_tab: false, children: [] }])
          }
        >
          Add a link
        </button>
        <button type="submit" className="btn btn-ink" disabled={busy}>
          {busy ? "Saving…" : "Save menu"}
        </button>
      </Form>
    </section>
  );
}

type ViewItem = { id: number; label: string; href: string; children: ViewItem[] };

/** What an Editor sees: the menu as it is, without controls. */
export function MenuView({ name, location, items }: { name: string; location: string; items: ViewItem[] }) {
  const headingId = `menu-${location}`;
  const row = (n: ViewItem) => (
    <div className="work-row">
      <span className="font-medium">{n.label}</span>
      <span className="text-sm text-fg-2 break-all">{n.href}</span>
    </div>
  );
  return (
    <section className="panel grid content-start gap-4" aria-labelledby={headingId}>
      <h2 id={headingId} className="dash-h2">
        {name}
      </h2>
      {items.length ? (
        <ul className="grid gap-1">
          {items.map((n) => (
            <li key={n.id}>
              {row(n)}
              {n.children.length ? (
                <ul className="menu-children grid gap-1">
                  {n.children.map((c) => (
                    <li key={c.id}>{row(c)}</li>
                  ))}
                </ul>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="dash-empty">No links yet.</p>
      )}
    </section>
  );
}
