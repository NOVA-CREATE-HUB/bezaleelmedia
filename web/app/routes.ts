import { type RouteConfig, index, layout, prefix, route } from "@react-router/dev/routes";

/* Every public page in the brief, each with its own module. */
export default [
  index("routes/home.tsx"),
  route("about", "routes/about.tsx"),
  route("services", "routes/services.tsx"),
  route("services/:slug", "routes/service.tsx"),
  route("portfolio", "routes/portfolio.tsx"),
  route("portfolio/:slug", "routes/project.tsx"),
  route("showreel", "routes/showreel.tsx"),
  route("clients", "routes/clients.tsx"),
  route("journal", "routes/journal.tsx"),
  route("journal/:slug", "routes/post.tsx"),
  route("book", "routes/book.tsx"),
  route("contact", "routes/contact.tsx"),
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
