import { describe, expect, it } from "vitest";

import { MAX_BATCH, isTrackedPath, outboundTarget, trackCard, utmFrom, validEvents } from "./events";

describe("utmFrom", () => {
  it("reads the three UTM tags and trims them to the backend's lengths", () => {
    const search = new URLSearchParams({
      utm_source: " instagram ",
      utm_medium: "social",
      utm_campaign: "x".repeat(150),
      other: "ignored",
    });
    expect(utmFrom(search)).toEqual({ utm_source: "instagram", utm_medium: "social", utm_campaign: "x".repeat(100) });
  });

  it("leaves out tags that are missing or empty", () => {
    expect(utmFrom(new URLSearchParams("utm_source=&q=1"))).toEqual({});
  });
});

describe("isTrackedPath", () => {
  it("counts the public pages", () => {
    for (const path of ["/", "/about", "/services", "/services/weddings", "/portfolio/a-day", "/journal/x", "/book", "/contact/"]) {
      expect(isTrackedPath(path), path).toBe(true);
    }
  });

  it("never counts the dashboard, the portal, sign-in or previews", () => {
    for (const path of ["/dashboard", "/dashboard/editor", "/account", "/account/profile", "/login", "/preview", "/signup", "/services/a/b"]) {
      expect(isTrackedPath(path), path).toBe(false);
    }
  });
});

describe("outboundTarget", () => {
  const host = "bezaleel.example";
  it("names WhatsApp, phone, email and social links", () => {
    expect(outboundTarget("https://wa.me/233240000000", host)).toBe("whatsapp");
    expect(outboundTarget("tel:+233240000000", host)).toBe("phone");
    expect(outboundTarget("mailto:hello@bezaleel.example", host)).toBe("email");
    expect(outboundTarget("https://www.instagram.com/bezaleelmedia", host)).toBe("instagram");
    expect(outboundTarget("https://youtu.be/abc", host)).toBe("youtube");
    expect(outboundTarget("https://elsewhere.org/", host)).toBe("other");
  });

  it("ignores links that stay on our site", () => {
    expect(outboundTarget("/portfolio", host)).toBeNull();
    expect(outboundTarget("https://www.bezaleel.example/book", host)).toBeNull();
    expect(outboundTarget("#main", host)).toBeNull();
    expect(outboundTarget("http://localhost:5402/x", "localhost:5402")).toBeNull();
  });
});

describe("validEvents", () => {
  it("keeps good events and drops bad ones one by one", () => {
    const events = validEvents({
      events: [
        { type: "cta_click", path: "/", value: { label: "Book a project", location: "hero" } },
        { type: "not_a_type" },
        { type: "impression", content_type: "project", object_id: -3 },
        { type: "scroll_depth", value: { percent: 50 } },
        { type: "field_completed", value: { form: "booking", field: { nested: "no" } } },
      ],
    });
    expect(events.map((e) => e.type)).toEqual(["cta_click", "scroll_depth"]);
  });

  it("refuses a batch that is too big, empty or not a batch", () => {
    const many = Array.from({ length: MAX_BATCH + 1 }, () => ({ type: "page_view" }));
    expect(validEvents({ events: many })).toEqual([]);
    expect(validEvents({ events: [] })).toEqual([]);
    expect(validEvents([{ type: "page_view" }])).toEqual([]);
    expect(validEvents(null)).toEqual([]);
  });

  it("refuses long free text", () => {
    expect(validEvents({ events: [{ type: "cta_click", value: { label: "x".repeat(500) } }] })).toEqual([]);
  });
});

describe("trackCard", () => {
  it("marks a card only when it has an id", () => {
    expect(trackCard("project", undefined)).toEqual({});
    expect(trackCard("service", 7, 2)).toEqual({
      "data-track-impression": "",
      "data-track-type": "service",
      "data-track-id": "7",
      "data-track-position": "2",
    });
  });
});
