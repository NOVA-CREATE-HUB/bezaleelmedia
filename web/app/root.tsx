import {
  isRouteErrorResponse,
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
  useRouteLoaderData,
} from "react-router";

import type { Route } from "./+types/root";
import "./styles/app.css";

import { SiteFooter } from "~/components/layout/SiteFooter";
import { SiteHeader } from "~/components/layout/SiteHeader";
import { apiGet } from "~/lib/api/client.server";
import { siteSchema, type Site } from "~/lib/api/schemas";

/**
 * Site settings (menus, contact details, default SEO) for every page. If the
 * API is down the site still renders with fallback menus rather than a blank
 * screen; the failure is logged on the server.
 */
export async function loader() {
  try {
    return { site: await apiGet("/site/", siteSchema) };
  } catch (error) {
    console.error("[root] site settings unavailable:", error);
    return { site: null as Site | null };
  }
}

export function Layout({ children }: { children: React.ReactNode }) {
  const site = useRouteLoaderData<typeof loader>("root")?.site ?? null;

  return (
    <html lang="en-GH">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="theme-color" content="#0e0d0c" />
        <Meta />
        <Links />
      </head>
      <body className="flex min-h-dvh flex-col">
        <SiteHeader site={site} />
        <main id="main" tabIndex={-1} className="flex-1 focus:outline-none">
          {children}
        </main>
        <SiteFooter site={site} />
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
  const stack = import.meta.env.DEV && error instanceof Error ? error.stack : undefined;

  return (
    <section className="frame flex flex-col gap-6 py-(--section-gap)">
      <p className="label text-safelight">{notFound ? "404" : "Error"}</p>
      <h1 className="font-display text-display">{title}</h1>
      <p className="max-w-xl text-lead text-muted">{details}</p>
      <p>
        <a href="/" className="label inline-block rounded-full bg-bone px-5 py-3 text-ink hover:bg-safelight">
          Back to the home page
        </a>
      </p>
      {stack ? (
        <pre className="overflow-x-auto rounded-lg bg-ink-raised p-4 text-sm text-muted">
          <code>{stack}</code>
        </pre>
      ) : null}
    </section>
  );
}
