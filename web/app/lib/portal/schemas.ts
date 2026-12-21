import { z } from "zod";

/*
 * The client portal's shapes, from the backend's customer serializers
 * (apps/customers/serializers.py). Optional extras default, so a new field
 * on the server never breaks a page.
 */

const blank = z.string().nullish().transform((v) => v ?? "");

export const bookingSchema = z.object({
  reference: z.string(),
  kind: z.string().default("booking"),
  kind_label: blank,
  service: z.object({ slug: z.string(), title: z.string() }).nullable().default(null),
  status: z.string(),
  status_label: blank,
  preferred_date: z.string().nullable().default(null),
  location: blank,
  budget_label: blank,
  created_at: z.string(),
  updated_at: z.string(),
  contact_name: blank,
});

export type Booking = z.infer<typeof bookingSchema>;

export const bookingListSchema = z.array(bookingSchema);

export const messageSchema = z.object({
  id: z.number(),
  body: z.string(),
  from_customer: z.boolean(),
  author_name: blank,
  created_at: z.string(),
});

export type Message = z.infer<typeof messageSchema>;

export const quoteSchema = z.object({
  id: z.number(),
  // DRF sends decimals as strings ("4500.00").
  amount: z.union([z.string(), z.number()]).transform(String),
  currency: z.string().default("GHS"),
  description: blank,
  document_url: blank,
  valid_until: z.string().nullable().default(null),
  status: z.string(),
  status_label: blank,
  is_expired: z.boolean().default(false),
  customer_note: blank,
  responded_at: z.string().nullable().default(null),
  created_at: z.string(),
});

export type Quote = z.infer<typeof quoteSchema>;

export const fileSchema = z.object({
  id: z.number(),
  original_name: z.string(),
  size: z.number().default(0),
  mime_type: blank,
  note: blank,
  url: blank,
  created_at: z.string(),
});

export type ReferenceFile = z.infer<typeof fileSchema>;

export const reviewSchema = z.object({
  quote: z.string(),
  author_role: blank,
  company: blank,
  consent_to_publish: z.boolean().default(true),
  status: z.string(),
});

export const timelineStepSchema = z.object({
  status: z.string(),
  label: z.string(),
  reached: z.boolean(),
  current: z.boolean(),
});

export type TimelineStep = z.infer<typeof timelineStepSchema>;

export const bookingDetailSchema = bookingSchema.extend({
  description: blank,
  timeline: z.array(timelineStepSchema).default([]),
  messages: z.array(messageSchema).default([]),
  quotes: z.array(quoteSchema).default([]),
  files: z.array(fileSchema).default([]),
  review: reviewSchema.nullable().default(null),
  can_review: z.boolean().default(false),
});

export type BookingDetail = z.infer<typeof bookingDetailSchema>;
