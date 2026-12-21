import { data } from "react-router";
import { z } from "zod";

import type { Route } from "./+types/media-picker";
import { staffGet } from "~/lib/api/staff.server";
import { requireStaff } from "~/lib/auth/session.server";
import type { MediaChoice } from "~/lib/dashboard/content";
import { mediaSchema, toChoice } from "~/lib/dashboard/content.server";

/*
 * /dashboard/media/picker?search=&page=: the images the editor's image
 * picker shows, newest first, as JSON (GET /dashboard/media/?kind=image).
 * A resource route: the picker loads it with a fetcher.
 */

export type PickerPage = { results: MediaChoice[]; page: number; hasNext: boolean; count: number; error?: string };

const PAGE_SIZE = 24;

export async function loader({ request }: Route.LoaderArgs) {
  const staff = await requireStaff(request);
  const url = new URL(request.url);
  const search = (url.searchParams.get("search") ?? "").trim().slice(0, 100);
  const pageNumber = Math.max(1, Number(url.searchParams.get("page")) || 1);
  const params = new URLSearchParams({ kind: "image", page_size: String(PAGE_SIZE) });
  if (search) params.set("search", search);
  if (pageNumber > 1) params.set("page", String(pageNumber));
  try {
    const page = await staffGet(
      staff,
      `/dashboard/media/?${params}`,
      z.object({ count: z.number(), next: z.string().nullable().optional(), results: z.array(mediaSchema) }),
    );
    return data<PickerPage>(
      {
        results: page.results.filter((m) => !m.kind || m.kind === "image").map(toChoice),
        page: pageNumber,
        hasNext: Boolean(page.next),
        count: page.count,
      },
      { headers: staff.headers },
    );
  } catch (error) {
    console.error("[media-picker] list failed:", error);
    return data<PickerPage>(
      { results: [], page: pageNumber, hasNext: false, count: 0, error: "Couldn't load the media library just now. Try again in a moment." },
      { headers: staff.headers },
    );
  }
}
