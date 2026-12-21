/*
 * Enquiry statuses and kinds, as the backend's Enquiry model names them.
 * Shared by the server (filters) and the pages (labels, the status menu).
 */

export const ENQUIRY_STATUSES = ["new", "in_progress", "quoted", "booked", "completed", "closed", "spam"] as const;
export type EnquiryStatus = (typeof ENQUIRY_STATUSES)[number];

export const ENQUIRY_STATUS_LABEL: Record<EnquiryStatus, string> = {
  new: "New",
  in_progress: "In progress",
  quoted: "Quoted",
  booked: "Booked",
  completed: "Completed",
  closed: "Closed",
  spam: "Spam",
};

export const ENQUIRY_KINDS = ["booking", "contact"] as const;

export const ENQUIRY_KIND_LABEL: Record<(typeof ENQUIRY_KINDS)[number], string> = {
  booking: "Book a project",
  contact: "Contact",
};

export function statusLabel(status: string): string {
  return ENQUIRY_STATUS_LABEL[status as EnquiryStatus] ?? status;
}

export function kindLabel(kind: string): string {
  return ENQUIRY_KIND_LABEL[kind as (typeof ENQUIRY_KINDS)[number]] ?? kind;
}

/** Enquiries per inbox page. */
export const PAGE_SIZE = 20;
