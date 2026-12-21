/*
 * Words and numbers for the client portal: statuses in the client's terms,
 * dates, money in cedis, file sizes and the backend's error messages.
 */

/** How a client reads each booking status. */
const STATUS_WORDS: Record<string, string> = {
  new: "Received",
  in_progress: "In progress",
  quoted: "Quote sent",
  booked: "Booked",
  completed: "Completed",
  closed: "Closed",
};

export function bookingStatus(status: string, fallback = ""): string {
  return STATUS_WORDS[status] ?? (fallback || status.replace(/_/g, " "));
}

/** What happens next, in one sentence, for each status. */
const NEXT_STEP: Record<string, string> = {
  new: "We have your request and will be in touch soon, usually within one working day.",
  in_progress: "We're working out the details with you. Messages from the team appear below.",
  quoted: "Your quote is ready. Have a look below and accept it when you're happy.",
  booked: "You're booked in. We'll keep you posted here as the day gets closer.",
  completed: "This project is complete. Thank you for working with us.",
  closed: "This request is closed. Message us if you'd like to pick it up again.",
};

export function nextStep(status: string): string {
  return NEXT_STEP[status] ?? "We'll keep you posted here.";
}

const DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Accra" });
const DAY_TIME = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Africa/Accra",
});

/** "21 December 2026" from a date ("2026-12-21") or a timestamp. Empty if unreadable. */
export function longDate(value: string | null | undefined): string {
  if (!value) return "";
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T12:00:00Z` : value);
  return Number.isNaN(date.getTime()) ? "" : DAY.format(date);
}

/** "21 Dec, 14:05" for messages. */
export function stamp(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : DAY_TIME.format(date);
}

/** "GH₵ 4,500" (pesewas only when there are some). */
export function money(amount: string | number, currency = "GHS"): string {
  const value = Number(amount);
  if (!Number.isFinite(value)) return String(amount);
  const symbol = currency === "GHS" ? "GH₵" : currency;
  const digits = Number.isInteger(value) ? 0 : 2;
  return `${symbol} ${value.toLocaleString("en-GB", { minimumFractionDigits: digits, maximumFractionDigits: 2 })}`;
}

/** "2.4 MB", "820 KB". */
export function fileSize(bytes: number): string {
  if (!bytes || bytes < 0) return "";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(/\.0$/, "")} MB`;
}

/*
 * What the backend accepts as a reference file (apps/media_library/uploads.py):
 * images up to 15 MB, PDF or Word documents up to 20 MB.
 */
const MB = 1024 * 1024;
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const DOC_TYPES = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];
export const FILE_ACCEPT = ".jpg,.jpeg,.png,.webp,.pdf,.doc,.docx";
export const FILE_HINT = "JPG, PNG or WebP images up to 15 MB, or PDF and Word documents up to 20 MB.";

/** A sentence saying what's wrong with the file, or null if it can go to the server. */
export function checkFile(file: { name: string; type: string; size: number }): string | null {
  if (!file.size) return "Choose a file to upload.";
  const ext = file.name.toLowerCase().split(".").pop() ?? "";
  const image = IMAGE_TYPES.includes(file.type) || ["jpg", "jpeg", "png", "webp"].includes(ext);
  const doc = DOC_TYPES.includes(file.type) || ["pdf", "doc", "docx"].includes(ext);
  if (!image && !doc) return `That type of file can't be added. ${FILE_HINT}`;
  if (image && file.size > 15 * MB) return "That image is over 15 MB. Please send a smaller copy.";
  if (doc && file.size > 20 * MB) return "That document is over 20 MB. Please send a smaller copy.";
  return null;
}

/** The first human message in a DRF error body, looking at the given fields first. */
export function firstError(body: unknown, keys: string[] = []): string | undefined {
  if (!body || typeof body !== "object") return undefined;
  const record = body as Record<string, unknown>;
  for (const key of [...keys, "non_field_errors", "detail"]) {
    const value = record[key];
    if (typeof value === "string" && value) return value;
    if (Array.isArray(value) && typeof value[0] === "string") return value[0];
  }
  return undefined;
}

/** Every field's first message, for forms that show errors beside each field. */
export function fieldErrors<K extends string>(body: unknown, keys: readonly K[]): Partial<Record<K, string>> {
  const out: Partial<Record<K, string>> = {};
  if (!body || typeof body !== "object") return out;
  for (const key of keys) {
    const message = firstError({ [key]: (body as Record<string, unknown>)[key] }, [key]);
    if (message) out[key] = message;
  }
  return out;
}

export const UNREACHABLE = "We couldn't reach the Bezaleel server, so nothing was sent. Please try again in a moment.";
export const TRY_AGAIN = "Something went wrong on our side. Please try again.";
