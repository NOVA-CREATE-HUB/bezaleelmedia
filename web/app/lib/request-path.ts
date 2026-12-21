/**
 * The page address a loader is serving, without trailing slash.
 *
 * On a first load the request is the page itself (/services). When someone
 * navigates inside the site, React Router fetches the data from
 * /services.data (and /_root.data for the home page), so reading
 * request.url directly finds the wrong page. Every loader that looks
 * something up by address goes through this.
 */
export function requestPath(request: Request): string {
  let path = new URL(request.url).pathname;
  if (path === "/_root.data") return "/";
  path = path.replace(/\.data$/, "");
  path = path.replace(/\/+$/, "");
  return path || "/";
}
