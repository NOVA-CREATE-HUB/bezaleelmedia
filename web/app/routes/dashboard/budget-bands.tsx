import { z } from "zod";
import { data, Form, useNavigation } from "react-router";

import type { Route } from "./+types/budget-bands";
import { DashboardError } from "~/components/dashboard/DashboardError";
import { BandSetEditor, type BandReply } from "~/components/dashboard/site/BandSetEditor";
import { Card, FormStatus, PageHead } from "~/components/dashboard/site/fields";
import { requireStaff } from "~/lib/auth/session.server";
import { bandSetSchema, allowOnly, getBandSets, save } from "~/lib/dashboard/site.server";

/*
 * /dashboard/budget-bands: the price lists behind the booking form's budget
 * question. Administrators only (core.manage_settings). Each version is a
 * BudgetRangeSet; exactly one is on the booking form. Enquiries keep the
 * band and version they were made under, so changing prices never rewrites
 * history.
 */

export async function loader({ request }: Route.LoaderArgs) {
  const staff = await requireStaff(request);
  allowOnly(staff, (p) => p.can_manage_settings);
  const sets = await getBandSets(staff);
  return data({ sets }, { headers: staff.headers });
}

const INTENTS = ["create", "save", "activate", "duplicate", "delete"] as const;

export async function action({ request }: Route.ActionArgs) {
  const staff = await requireStaff(request);
  allowOnly(staff, (p) => p.can_manage_settings);
  const form = await request.formData();
  const intent = String(form.get("intent") ?? "");
  const id = Number(form.get("id")) || null;
  const at = Date.now();
  const reply = (r: Omit<BandReply, "at" | "intent" | "id">) => data<BandReply>({ ...r, intent, id, at }, { headers: staff.headers });

  if (!(INTENTS as readonly string[]).includes(intent) || (intent !== "create" && !id)) {
    return reply({ ok: false, errors: { form: "That action isn't available. Refresh the page and try again." } });
  }
  const name = String(form.get("name") ?? "").trim();

  if (intent === "create") {
    const result = await save(staff, "POST", "/dashboard/budget-bands/", { name, currency: "GHS", ranges: [] }, bandSetSchema);
    return data<BandReply>(
      result.ok ? { intent, id: null, ok: true, at } : { intent, id: null, ok: false, errors: result.errors, at },
      { headers: staff.headers },
    );
  }
  if (intent === "save") {
    let ranges: unknown;
    try {
      ranges = JSON.parse(String(form.get("ranges") ?? "[]"));
    } catch {
      return reply({ ok: false, errors: { form: "The bands couldn't be read. Please try again." } });
    }
    const body = {
      name,
      effective_from: String(form.get("effective_from") ?? "") || null,
      notes: String(form.get("notes") ?? "").trim(),
      ranges,
    };
    const result = await save(staff, "PATCH", `/dashboard/budget-bands/${id}/`, body, bandSetSchema);
    return reply(result.ok ? { ok: true } : { ok: false, errors: bandErrors(result.errors) });
  }
  if (intent === "activate") {
    const result = await save(staff, "POST", `/dashboard/budget-bands/${id}/activate/`, undefined, bandSetSchema);
    return reply(result.ok ? { ok: true } : { ok: false, errors: result.errors });
  }
  if (intent === "duplicate") {
    const result = await save(staff, "POST", `/dashboard/budget-bands/${id}/duplicate/`, { name }, bandSetSchema);
    return reply(result.ok ? { ok: true } : { ok: false, errors: result.errors });
  }
  const result = await save(staff, "DELETE", `/dashboard/budget-bands/${id}/`, undefined, z.unknown(), [204, 200]);
  return reply(result.ok ? { ok: true } : { ok: false, errors: result.errors });
}

/** Band rows come back as `ranges: [{...}, {min_amount: [...]}]`; say which row in plain words. */
function bandErrors(errors: Record<string, string | undefined>) {
  if (errors.ranges) return { ...errors, form: `Check the bands: ${errors.ranges}`, ranges: undefined };
  return errors;
}

export function meta() {
  return [{ title: "Budget bands | Bezaleel Studio" }, { name: "robots", content: "noindex" }];
}

export default function BudgetBandsPage({ loaderData, actionData }: Route.ComponentProps) {
  const { sets } = loaderData;
  const navigation = useNavigation();
  const f = navigation.state === "submitting" ? navigation.formData : undefined;
  const busy = f ? `${String(f.get("intent") ?? "")}-${String(f.get("id") ?? "")}` : null;
  const created = actionData?.intent === "create" ? actionData : undefined;
  const deleted = actionData?.intent === "delete" && actionData.ok ? actionData : undefined;
  const ordered = [...sets].sort((a, b) => Number(b.is_active) - Number(a.is_active));

  return (
    <div className="grid gap-[clamp(20px,2.4vw,32px)]">
      <PageHead
        eyebrow="Site"
        title="Budget bands"
        intro="The price ranges visitors choose from on the booking form. Keep old versions for the record and switch to a new one when prices change."
      />

      {deleted ? (
        <p role="status" className="dash-success">
          Version deleted.
        </p>
      ) : null}
      {actionData?.intent === "delete" && !actionData.ok ? <FormStatus done={false} errors={actionData.errors} stamp={actionData.at} /> : null}

      <div className="dash-grid">
        {ordered.map((set) => (
          <BandSetEditor
            // Fresh rows after each successful change, so they match what was saved.
            key={`${set.id}-${set.updated_at}`}
            set={set}
            reply={actionData && actionData.intent !== "create" && actionData.intent !== "delete" ? actionData : undefined}
            busy={busy}
          />
        ))}

        <Card id="new-version" title="Start a new version" intro="It starts empty and isn't used until you choose it for the booking form.">
          <FormStatus done={Boolean(created?.ok)} errors={created?.errors} stamp={created?.at} doneText="Version made. Add its bands above." />
          <Form method="post" className="grid gap-4" key={created?.ok ? created.at : "new"}>
            <div className="field">
              <label htmlFor="new-name">Version name</label>
              <input id="new-name" name="name" className="input" placeholder="2027 price list" maxLength={80} required />
            </div>
            <p>
              <button type="submit" name="intent" value="create" className="btn btn-ink" disabled={busy !== null}>
                {busy === "create-" ? "Making it…" : "Make the version"}
              </button>
            </p>
          </Form>
        </Card>
      </div>
    </div>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return <DashboardError error={error} />;
}
