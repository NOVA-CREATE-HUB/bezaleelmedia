import { type RouteConfig, index, route } from "@react-router/dev/routes";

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
  route("dashboard", "routes/dashboard.tsx"),
  route("*", "routes/not-found.tsx"),
] satisfies RouteConfig;
