import { type RouteConfig, index, layout, prefix, route } from "@react-router/dev/routes";

/*
 * Every public page in the brief. Pages not built yet share routes/page.tsx
 * (one title per path in lib/pages.ts); each gets its own module when its
 * design and endpoint are ready, and its line here changes then.
 */
export default [
  index("routes/home.tsx"),
  route("about", "routes/page.tsx", { id: "about" }),
  route("services", "routes/page.tsx", { id: "services" }),
  route("portfolio", "routes/page.tsx", { id: "portfolio" }),
  route("showreel", "routes/page.tsx", { id: "showreel" }),
  route("clients", "routes/page.tsx", { id: "clients" }),
  route("journal", "routes/page.tsx", { id: "journal" }),
  route("book", "routes/page.tsx", { id: "book" }),
  route("contact", "routes/page.tsx", { id: "contact" }),
  // One sign-in for clients and staff; the account's role picks the area.
  route("login", "routes/login.tsx"),
  route("logout", "routes/logout.tsx"),
  route("account", "routes/account.tsx"),
  // The studio dashboard. Each staff role lands on its own overview.
  ...prefix("dashboard", [
    layout("routes/dashboard/layout.tsx", [
      index("routes/dashboard/index.tsx"),
      route("editor", "routes/dashboard/desk.tsx", { id: "desk-editor" }),
      route("publisher", "routes/dashboard/desk.tsx", { id: "desk-publisher" }),
      route("admin", "routes/dashboard/desk.tsx", { id: "desk-admin" }),
      route("enquiries", "routes/dashboard/enquiries.tsx"),
      route("enquiries/export", "routes/dashboard/enquiries-export.ts"),
      route("enquiries/:id", "routes/dashboard/enquiry.tsx"),
      route("account", "routes/dashboard/account.tsx"),
      route("*", "routes/dashboard/not-found.tsx"),
    ]),
  ]),
  route("*", "routes/not-found.tsx"),
] satisfies RouteConfig;
