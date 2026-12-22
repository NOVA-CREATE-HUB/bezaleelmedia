import {
  isRouteErrorResponse,
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
  useLocation,
  useRouteLoaderData,
} from "react-router";

import type { Route } from "./+types/root";
import "./styles/app.css";

import { SiteFooter } from "~/components/layout/SiteFooter";
import { SiteHeader } from "~/components/layout/SiteHeader";
import { apiGet } from "~/lib/api/client.server";
import { siteSchema, type Site } from "~/lib/api/schemas";
import { CookieConsent } from "~/components/layout/CookieConsent";
import { Tracker } from "~/components/layout/Tracker";
import { recordPageView } from "~/lib/analytics/collect.server";
import { isStaff } from "~/lib/auth/roles";
import { getViewer } from "~/lib/auth/session.server";
import { siteOrigin } from "~/lib/env.server";

/**
 * Site settings (menus, contact details, default SEO) for every page. If the
 * API is down the site still renders with fallback menus rather than a blank
 * screen; the failure is logged on the server.
 */
export async function loader({ request }: Route.LoaderArgs) {
  // Only the name and role reach the page, for the header's account link.
  const viewer = await getViewer(request);
  const signedIn = viewer ? { name: viewer.name, role: viewer.role } : null;
  // Every page's canonical link, share card and schema data are built from this.
  const origin = siteOrigin(request);
  // Not awaited: the page never waits for analytics.
  recordPageView(request, viewer);
  try {
    return {
      site: await apiGet("/site/", siteSchema),
      viewer: signedIn,
      origin,
    };
  } catch (error) {
    console.error("[root] site settings unavailable:", error);
    return { site: null as Site | null, viewer: signedIn, origin };
  }
}

const PRIVATE_PATHS = [
  "/dashboard",
  "/account",
  "/preview",
  "/login",
  "/logout",
  "/signup",
  "/verify-email",
  "/reset-password",
];

export function Layout({ children }: { children: React.ReactNode }) {
  const root = useRouteLoaderData<typeof loader>("root");
  const site = root?.site ?? null;
  // The dashboard has its own frame (sidebar, top bar), not the public site's.
  const path = useLocation().pathname;
  const dashboard = path === "/dashboard" || path.startsWith("/dashboard/");
  // Signed-in areas and one-off links never belong in search results.
  const privatePage = PRIVATE_PATHS.some(
    (p) => path === p || path.startsWith(`${p}/`),
  );
  const staff = root?.viewer ? isStaff(root.viewer.role) : false;

  return (
    <html lang="en-GH">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="theme-color" content="#f5f5f5" />
        {privatePage ? (
          <meta name="robots" content="noindex, nofollow" />
        ) : null}
        <link rel="manifest" href="/site.webmanifest" />
        <link rel="icon" href="/favicon.ico" sizes="any" />
        <link
          rel="icon"
          type="image/png"
          href="/brand/favicon-64.png"
          sizes="64x64"
        />
        <link rel="apple-touch-icon" href="/brand/apple-touch-icon.png" />
        <Meta />
        <Links />
      </head>
      <body>
        {dashboard ? (
          children
        ) : (
          <>
            <SiteHeader site={site} viewer={root?.viewer ?? null} />
            <main id="main" tabIndex={-1} className="sheet focus:outline-none">
              {children}
            </main>
            <SiteFooter site={site} />
            {/* Staff browsing the site are never counted. */}
            {staff ? null : (
              <>
                <Tracker />
                <CookieConsent />
              </>
            )}
          </>
        )}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export default function App() {
  return <Outlet />;
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  const title = notFound ? "This frame is missing" : "Something went wrong";
  const details = notFound
    ? "The page you were looking for has moved or never existed."
    : "We could not load this page. Please try again in a moment.";
  const stack =
    import.meta.env.DEV && error instanceof Error ? error.stack : undefined;

  return (
    <section className="w page-top flex flex-col items-start gap-6">
      <p className="eb">{notFound ? "404" : "Error"}</p>
      <h1 className="h1">{title}</h1>
      <p className="sub max-w-xl text-fg-2">{details}</p>
      <a href="/" className="btn btn-lg btn-ink mt-2">
        Back to the home page
      </a>
      {stack ? (
        <pre className="card w-full overflow-x-auto p-4 text-sm text-fg-2">
          <code>{stack}</code>
        </pre>
      ) : null}
    </section>
  );
}
