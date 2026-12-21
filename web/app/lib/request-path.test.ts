import { describe, expect, it } from "vitest";

import { requestPath } from "~/lib/request-path";

const req = (path: string) => new Request(`http://localhost${path}`);

describe("requestPath", () => {
  it("reads a first page load as it is", () => {
    expect(requestPath(req("/services"))).toBe("/services");
  });

  it("reads the data request made when navigating inside the site as the page", () => {
    expect(requestPath(req("/services.data"))).toBe("/services");
    expect(requestPath(req("/about.data?_routes=routes%2Fpage"))).toBe("/about");
  });

  it("reads the home page's data request as the home page", () => {
    expect(requestPath(req("/_root.data"))).toBe("/");
  });

  it("ignores a trailing slash, as CMS page paths have one", () => {
    expect(requestPath(req("/about/"))).toBe("/about");
    expect(requestPath(req("/"))).toBe("/");
  });
});
