import { describe, expect, it } from "vitest";

import { actionVerb, cleanDate, dayRange, guardMessage, isStaffRole, itemLink, typeLabel } from "./admin";

describe("guardMessage", () => {
  it("puts the backend's two guards in plain words", () => {
    expect(guardMessage("Bezaleel needs at least one active administrator.")).toMatch(/only active Administrator left/);
    expect(guardMessage("You can't remove your own administrator access.")).toMatch(/Ask another Administrator/);
  });

  it("passes anything else on", () => {
    expect(guardMessage("Someone already uses this email.")).toBe("Someone already uses this email.");
  });
});

describe("isStaffRole", () => {
  it("knows the three staff roles only", () => {
    expect(isStaffRole("publisher")).toBe(true);
    expect(isStaffRole("customer")).toBe(false);
    expect(isStaffRole(undefined)).toBe(false);
  });
});

describe("itemLink", () => {
  it("opens content, enquiries, media and videos by id", () => {
    expect(itemLink("project", "12")).toBe("/dashboard/content/projects/12");
    expect(itemLink("testimonial", "3")).toBe("/dashboard/content/testimonials/3");
    expect(itemLink("enquiry", "6")).toBe("/dashboard/enquiries/6");
    expect(itemLink("mediaasset", "40")).toBe("/dashboard/media/40");
    expect(itemLink("video", "2")).toBe("/dashboard/videos/2");
  });

  it("opens the single screens without an id", () => {
    expect(itemLink("sitesettings", "1")).toBe("/dashboard/settings");
    expect(itemLink("homepage", "1")).toBe("/dashboard/home");
    expect(itemLink("menu", "main")).toBe("/dashboard/menus");
    expect(itemLink("budgetrangeset", "2")).toBe("/dashboard/budget-bands");
    expect(itemLink("user", "7", "esi@bezaleel.example")).toBe("/dashboard/users?q=esi%40bezaleel.example");
  });

  it("has no link for deleted items, unknown types or odd ids", () => {
    expect(itemLink("", "")).toBeNull();
    expect(itemLink("post", "4")).toBe("/dashboard/content/posts/4");
    expect(itemLink("project", "../settings")).toBeNull();
  });
});

describe("labels", () => {
  it("names types and actions for people", () => {
    expect(typeLabel("mediaasset")).toBe("Media file");
    expect(typeLabel("nothing")).toBe("");
    expect(actionVerb("logged_in")).toBe("signed in");
    expect(actionVerb("archived", "Archived")).toBe("archived");
  });
});

describe("dates", () => {
  it("keeps only real days", () => {
    expect(cleanDate("2026-12-03")).toBe("2026-12-03");
    expect(cleanDate("2026-02-30")).toBe("");
    expect(cleanDate("yesterday")).toBe("");
    expect(cleanDate(null)).toBe("");
  });

  it("turns From and To into since and until, To included", () => {
    expect(dayRange("2026-12-01", "2026-12-31")).toEqual({ since: "2026-12-01T00:00:00Z", until: "2027-01-01T00:00:00Z" });
    expect(dayRange("", "")).toEqual({});
  });
});
