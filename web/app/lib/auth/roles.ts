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
export type StaffRole = Exclude<Role, "customer">;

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

/** Each staff role has its own dashboard; clients have the portal. */
export const DESKS = {
  editor: "/dashboard/editor",
  publisher: "/dashboard/publisher",
  administrator: "/dashboard/admin",
} as const satisfies Record<StaffRole, string>;

/** The area a role works in: the portal for clients, the dashboard for staff. */
export function areaFor(role: Role): "/account" | "/dashboard" {
  return isStaff(role) ? "/dashboard" : "/account";
}

/** Where someone lands: clients in the portal, staff on their own role's dashboard. */
export function homeFor(role: Role): string {
  return role === "customer" ? "/account" : DESKS[role];
}

/** The role a dashboard address belongs to, or null if it is shared (or not a dashboard). */
export function deskRole(path: string): StaffRole | null {
  const clean = path.replace(/\/+$/, "");
  for (const [role, desk] of Object.entries(DESKS)) {
    if (clean === desk) return role as StaffRole;
  }
  return null;
}

/** What the header link says once someone is signed in. */
export function homeLabel(role: Role): string {
  return isStaff(role) ? "Dashboard" : "My account";
}

/**
 * Where to go after signing in. A ?next= address is honoured only when it is
 * a path on this site inside the signed-in person's own area; anything else
 * (another site, the other area, the sign-in page itself) goes to their home.
 * Another role's dashboard is inside the area, and that page sends them on
 * to their own.
 */
export function afterSignIn(role: Role, next: string | null | undefined): string {
  const home = homeFor(role);
  const area = areaFor(role);
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return home;
  const path = next.split(/[?#]/)[0];
  return path === area || path.startsWith(`${area}/`) ? next : home;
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
