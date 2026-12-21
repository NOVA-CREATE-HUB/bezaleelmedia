/*
 * Dates and greetings for the dashboard, worked out on the server so the
 * page reads the same before and after it loads in the browser. Accra keeps
 * GMT all year, so UTC is local time for the studio.
 */

const DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const DAY_YEAR = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const TIME = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "UTC" });

/** "Today, 14:05", "Yesterday, 09:30", "3 Dec" or "3 Dec 2025". */
export function when(iso: string, now = new Date()): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const dayKey = (d: Date) => Math.floor(d.getTime() / 86_400_000);
  const days = dayKey(now) - dayKey(date);
  if (days === 0) return `Today, ${TIME.format(date)}`;
  if (days === 1) return `Yesterday, ${TIME.format(date)}`;
  return date.getUTCFullYear() === now.getUTCFullYear() ? DAY.format(date) : DAY_YEAR.format(date);
}

/** Like `when`, but always with the time: "Today, 14:05", "3 Dec, 09:30", "3 Dec 2025, 09:30". */
export function whenAt(iso: string, now = new Date()): string {
  const day = when(iso, now);
  if (!day || day.includes(",")) return day;
  return `${day}, ${TIME.format(new Date(iso))}`;
}

export function greeting(now = new Date()): string {
  const hour = now.getUTCHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export function firstName(name: string, email: string): string {
  return name.trim().split(/\s+/)[0] || email.split("@")[0];
}
