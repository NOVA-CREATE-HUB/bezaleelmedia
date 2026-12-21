/*
 * Who signs in and where each of them lands. One sign-in page serves
 * everyone; the role on the account decides the destination, so nobody has
 * to pick "staff" or "client" first.
 *
 * Roles come from the backend's /me/ (dashboard-api.md §2, portal plan
 * M5C.2): Editor, Publisher and Administrator are staff; Customer is the
 * client following their own bookings. The server enforces every rule; the
 * frontend only routes and hides what a role can't use.
 */

export const ROLES = ["customer", "editor", "publisher", "administrator"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  customer: "Client",
  editor: "Editor",
  publisher: "Publisher",
  administrator: "Administrator",
};

/** The backend names roles after groups ("Editor"); accept any case, and "admin". */
export function parseRole(value: unknown): Role | null {
  const name = String(value ?? "")
    .trim()
    .toLowerCase();
  if (name === "admin") return "administrator";
  return (ROLES as readonly string[]).includes(name) ? (name as Role) : null;
}

export function isStaff(role: Role): boolean {
  return role !== "customer";
}

/** Clients follow their bookings in the portal; staff work in the dashboard. */
export function homeFor(role: Role): "/account" | "/dashboard" {
  return isStaff(role) ? "/dashboard" : "/account";
}

/** What the header link says once someone is signed in. */
export function homeLabel(role: Role): string {
  return isStaff(role) ? "Dashboard" : "My account";
}

/**
 * Where to go after signing in. A ?next= address is honoured only when it is
 * a path on this site inside the signed-in person's own area; anything else
 * (another site, the other area, the sign-in page itself) goes home.
 */
export function afterSignIn(role: Role, next: string | null | undefined): string {
  const home = homeFor(role);
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return home;
  const path = next.split(/[?#]/)[0];
  return path === home || path.startsWith(`${home}/`) ? next : home;
}

/**
 * What each role can do, in the words staff and clients use. Mirrors the
 * capability table in the root README ("Roles and permissions") and the
 * customer portal plan; the server enforces it, this only explains it.
 */
export const ROLE_CAN: Record<Role, string[]> = {
  customer: [
    "Follow each booking from received to completed",
    "Message the Bezaleel team about your project",
    "Accept or decline quotes",
    "Share briefs, mood boards and scripts",
    "Leave a review when the work is done",
  ],
  editor: [
    "Write and edit drafts, upload media and fill in its details",
    "Preview your work and submit it for review",
    "Answer enquiries, update their status and add notes",
    "See how content and enquiries are doing",
  ],
  publisher: [
    "Everything an Editor can do",
    "Publish, unpublish and reject, and edit live content",
    "Edit the homepage and menus",
    "Export enquiries and analytics, and delete content and media",
  ],
  administrator: [
    "Everything a Publisher can do",
    "Site settings, contact details, social links and budget bands",
    "Add staff, change roles and deactivate accounts",
    "Read the activity log and get the weekly analytics digest",
  ],
};
