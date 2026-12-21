import { data, redirect } from "react-router";

import { requireStaff } from "~/lib/auth/session.server";

import { toPayload, type TypeDef } from "./content";
import { WORKFLOW_DONE, failure, previewAddress, send, unreachable, type ActionResult } from "./content.server";

/*
 * The editor's one action. The posted form holds the whole item as JSON
 * (`payload`), whether it changed (`dirty`) and the button pressed
 * (`intent`). Changes are saved first, then the workflow step runs, so
 * "Send for review" never sends an older version than the one on screen.
 *
 * New items: POST, then on to their own address. Delete: back to the list.
 */

const STEPS = new Set(["submit", "publish", "unpublish", "reject"]);

function readValues(form: FormData): Record<string, unknown> | null {
  try {
    const parsed = JSON.parse(String(form.get("payload") ?? "{}"));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export async function contentAction(request: Request, def: TypeDef, id: number | null) {
  const staff = await requireStaff(request);
  const form = await request.formData();
  const intent = String(form.get("intent") ?? "save");
  const reply = (result: ActionResult) => data(result, { headers: staff.headers });
  const values = readValues(form);
  const base = `/dashboard/${def.type}/`;

  if (id === null) {
    if (!values) return reply({ ok: false, message: "The form didn't arrive whole. Please try again.", errors: {}, checklist: [] });
    const created = await send(staff, "POST", base, toPayload(def, values));
    if (!created) return reply(unreachable());
    const newId = (created.body as { id?: unknown } | null)?.id;
    if (created.status === 201 && typeof newId === "number") {
      throw redirect(`/dashboard/content/${def.type}/${newId}?done=created`, { headers: staff.headers });
    }
    return reply(failure(created, `The ${def.noun} wasn't created. Please try again.`));
  }

  const item = `${base}${id}/`;

  if (intent === "delete") {
    const gone = await send(staff, "DELETE", item);
    if (!gone) return reply(unreachable());
    if (gone.status === 204 || gone.status === 404) {
      const name = String(form.get("name") ?? "").slice(0, 120);
      throw redirect(`/dashboard/content/${def.type}?deleted=${encodeURIComponent(name)}`, { headers: staff.headers });
    }
    return reply(failure(gone, `The ${def.noun} wasn't deleted. Please try again.`));
  }

  const dirty = form.get("dirty") === "1";
  let saved = false;
  if (intent === "save" || dirty) {
    if (!values) return reply({ ok: false, message: "The form didn't arrive whole. Please try again.", errors: {}, checklist: [] });
    const patched = await send(staff, "PATCH", item, toPayload(def, values));
    if (!patched) return reply(unreachable());
    if (patched.status !== 200) return reply(failure(patched, "Your changes weren't saved. Please try again."));
    saved = true;
  }
  if (intent === "save") return reply({ ok: true, message: WORKFLOW_DONE.save });

  const savedFirst = saved ? "Your changes were saved, but " : "";

  if (intent === "preview") {
    const link = await send(staff, "POST", `${item}preview-link/`);
    if (!link) return reply(unreachable());
    const url = link.status === 200 ? previewAddress(link.body) : null;
    if (url) {
      return reply({ ok: true, message: saved ? "Saved. Your preview is ready." : "Your preview is ready.", previewUrl: url });
    }
    const failed = failure(link, "The preview couldn't be made just now.");
    return reply(failed.ok ? failed : { ...failed, message: `${savedFirst}${failed.message}` });
  }

  if (!STEPS.has(intent)) {
    return reply({ ok: false, message: "That button isn't available here.", errors: {}, checklist: [] });
  }
  const note = String(form.get("note") ?? "").trim().slice(0, 1000);
  const stepped = await send(staff, "POST", `${item}${intent}/`, intent === "reject" ? { note } : undefined);
  if (!stepped) return reply(unreachable());
  if (stepped.status === 200) return reply({ ok: true, message: WORKFLOW_DONE[intent] });

  const failed = failure(stepped, "That didn't work. Please try again.");
  if (failed.ok) return reply(failed);
  if (intent === "publish" && failed.checklist.length) {
    return reply({ ...failed, message: `${savedFirst ? "Your changes were saved. " : ""}This can't go live yet. Fix these first:` });
  }
  if (failed.checklist.length && !Object.keys(failed.errors).length) {
    return reply({ ...failed, message: `${savedFirst}${failed.checklist.join(" ")}`, checklist: [] });
  }
  return reply({ ...failed, message: savedFirst ? `${savedFirst}${failed.message.charAt(0).toLowerCase()}${failed.message.slice(1)}` : failed.message });
}
