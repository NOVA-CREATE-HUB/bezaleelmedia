import { z } from "zod";

import { staffGet } from "~/lib/api/staff.server";
import type { Staff } from "~/lib/auth/session.server";

/*
 * The conversation around one enquiry (customer portal plan M5C.5 to M5C.7):
 * the message thread with private staff notes, quotes, and the files the
 * customer shared. apps/customers/dashboard.py.
 */

export const messageSchema = z.object({
  id: z.number(),
  body: z.string(),
  from_customer: z.boolean().default(false),
  author_name: z.string().default(""),
  is_internal: z.boolean().default(false),
  created_at: z.string(),
});
export type Message = z.infer<typeof messageSchema>;

export const quoteSchema = z.object({
  id: z.number(),
  amount: z.union([z.string(), z.number()]).transform(String),
  currency: z.string().default("GHS"),
  description: z.string().default(""),
  document_url: z.string().default(""),
  valid_until: z.string(),
  status: z.string(),
  status_label: z.string().default(""),
  is_expired: z.boolean().default(false),
  customer_note: z.string().default(""),
  responded_at: z.string().nullable().default(null),
  created_at: z.string(),
});
export type Quote = z.infer<typeof quoteSchema>;

export const fileSchema = z.object({
  id: z.number(),
  original_name: z.string(),
  size: z.number().default(0),
  mime_type: z.string().default(""),
  note: z.string().default(""),
  url: z.string().default(""),
  created_at: z.string(),
});
export type SharedFile = z.infer<typeof fileSchema>;

/** Each part loads on its own; null means that part couldn't load. */
export type Thread = { messages: Message[] | null; quotes: Quote[] | null; files: SharedFile[] | null };

async function part<T>(label: string, load: () => Promise<T>): Promise<T | null> {
  try {
    return await load();
  } catch (error) {
    console.error(`[enquiry] ${label} failed:`, error);
    return null;
  }
}

export async function loadThread(staff: Staff, id: number): Promise<Thread> {
  const [messages, quotes, files] = await Promise.all([
    part("messages", () => staffGet(staff, `/dashboard/enquiries/${id}/messages/`, z.array(messageSchema))),
    part("quotes", () => staffGet(staff, `/dashboard/enquiries/${id}/quotes/`, z.array(quoteSchema))),
    part("files", () => staffGet(staff, `/dashboard/enquiries/${id}/files/`, z.array(fileSchema))),
  ]);
  return { messages, quotes, files };
}
