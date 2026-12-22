import {
  type RouteConfig,
  index,
  layout,
  prefix,
  route,
} from "@react-router/dev/routes";

/* Every public page in the brief, each with its own module. */
export default [
  index("routes/home.tsx"),
  // For search engines: built from the live content on each request.
  route("sitemap.xml", "routes/sitemap[.]xml.ts"),
  route("robots.txt", "routes/robots[.]txt.ts"),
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
  route("privacy", "routes/privacy.tsx"),
  // The browser tracker's batches, forwarded to the backend (lib/analytics).
  route("events", "routes/events.ts"),
  // Drafts shown as they will look, from a signed preview link (dashboard editors).
  route("preview", "routes/preview.tsx"),
  // One sign-in for clients and staff; the account's role picks the area.
  route("login", "routes/login.tsx"),
  route("logout", "routes/logout.tsx"),
  route("signup", "routes/signup.tsx"),
  route("verify-email", "routes/verify-email.tsx"),
  route("reset-password", "routes/reset-password.tsx"),
  // The client portal: bookings, messages, quotes, files and reviews.
  route("account", "routes/account.tsx"),
  route("account/bookings/:reference", "routes/account/booking.tsx"),
  route("account/profile", "routes/account/profile.tsx"),
  // The addresses in the backend's emails (apps/customers/emails.py), no sign-in needed.
  route("account/verify", "routes/verify-email.tsx", {
    id: "email-verify-link",
  }),
  route("account/reset-password", "routes/reset-password.tsx", {
    id: "email-reset-link",
  }),
  route("account/forgot-password", "routes/reset-password.tsx", {
    id: "email-forgot-link",
  }),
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
      // How the website is doing, and each section as CSV (Publishers and up).
      route("analytics", "routes/dashboard/analytics.tsx"),
      route("analytics/export", "routes/dashboard/analytics-export.ts"),
      // Content: one list and one editor for every type (projects, services,
      // pages, testimonials, clients), plus the Publisher's review queue.
      route("review", "routes/dashboard/review.tsx"),
      route("content/:type", "routes/dashboard/content-list.tsx"),
      route("content/:type/new", "routes/dashboard/content-new.tsx"),
      route("content/:type/:id", "routes/dashboard/content-edit.tsx"),
      // The media library and videos.
      route("media", "routes/dashboard/media.tsx"),
      route("media/picker", "routes/dashboard/media-picker.ts"),
      route("media/:id", "routes/dashboard/media-item.tsx"),
      route("videos", "routes/dashboard/videos.tsx"),
      route("videos/:id", "routes/dashboard/video.tsx"),
      // The site itself: homepage, menus, settings, budget bands, customers, staff.
      route("home", "routes/dashboard/home-editor.tsx"),
      route("menus", "routes/dashboard/menus.tsx"),
      route("settings", "routes/dashboard/settings.tsx"),
      route("budget-bands", "routes/dashboard/budget-bands.tsx"),
      route("customers", "routes/dashboard/customers.tsx"),
      // Administrators only: staff accounts and the activity log.
      route("users", "routes/dashboard/users.tsx"),
      route("activity", "routes/dashboard/activity.tsx"),
      route("account", "routes/dashboard/account.tsx"),
      route("*", "routes/dashboard/not-found.tsx"),
    ]),
  ]),
  route("*", "routes/not-found.tsx"),
] satisfies RouteConfig;
