import { isRouteErrorResponse, Link } from "react-router";

/**
 * A dashboard page that couldn't load, shown inside the dashboard frame so
 * the sidebar and sign-out stay in reach. The server's own words are shown
 * when it sent some (e.g. "We couldn't reach the studio server.").
 */
export function DashboardError({ error }: { error: unknown }) {
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  const message =
    isRouteErrorResponse(error) && typeof error.data === "string" && !notFound
      ? error.data
      : notFound
        ? "There's no dashboard page at this address."
        : "This page didn't load. Please try again in a moment.";

  return (
    <div className="grid justify-items-start gap-4">
      <p className="eb">{notFound ? "404" : "Error"}</p>
      <h1 className="dash-title">{notFound ? "Page not found" : "Something went wrong"}</h1>
      <p className="sub max-w-[48ch] text-fg-2">{message}</p>
      <Link to="/dashboard" className="btn btn-ink mt-2">
        Back to your overview
      </Link>
    </div>
  );
}
