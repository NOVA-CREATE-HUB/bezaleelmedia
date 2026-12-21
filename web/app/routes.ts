import { type RouteConfig, index, route } from "@react-router/dev/routes";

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
  route("dashboard", "routes/dashboard.tsx"),
  route("*", "routes/not-found.tsx"),
] satisfies RouteConfig;
