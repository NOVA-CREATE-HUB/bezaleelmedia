import { describe, expect, it } from "vitest";

import { afterSignIn, homeFor, parseRole } from "./roles";

describe("parseRole", () => {
  it("reads the backend's group names in any case", () => {
    expect(parseRole("Editor")).toBe("editor");
    expect(parseRole("PUBLISHER")).toBe("publisher");
    expect(parseRole("Administrator")).toBe("administrator");
    expect(parseRole("admin")).toBe("administrator");
    expect(parseRole("customer")).toBe("customer");
  });

  it("rejects anything else", () => {
    expect(parseRole("superuser")).toBeNull();
    expect(parseRole("")).toBeNull();
    expect(parseRole(undefined)).toBeNull();
  });
});

describe("homeFor", () => {
  it("sends clients to the portal and staff to the dashboard", () => {
    expect(homeFor("customer")).toBe("/account");
    expect(homeFor("editor")).toBe("/dashboard");
    expect(homeFor("publisher")).toBe("/dashboard");
    expect(homeFor("administrator")).toBe("/dashboard");
  });
});

describe("afterSignIn", () => {
  it("keeps a next address inside the person's own area", () => {
    expect(afterSignIn("editor", "/dashboard/projects?page=2")).toBe("/dashboard/projects?page=2");
    expect(afterSignIn("customer", "/account/bookings/BZL-2026-0042")).toBe("/account/bookings/BZL-2026-0042");
  });

  it("never sends anyone into the other area", () => {
    expect(afterSignIn("customer", "/dashboard")).toBe("/account");
    expect(afterSignIn("publisher", "/account")).toBe("/dashboard");
  });

  it("refuses other sites and look-alike paths", () => {
    expect(afterSignIn("editor", "https://evil.example/dashboard")).toBe("/dashboard");
    expect(afterSignIn("editor", "//evil.example/dashboard")).toBe("/dashboard");
    expect(afterSignIn("editor", "/\\evil.example")).toBe("/dashboard");
    expect(afterSignIn("editor", "/dashboard-fake")).toBe("/dashboard");
    expect(afterSignIn("editor", null)).toBe("/dashboard");
  });
});
