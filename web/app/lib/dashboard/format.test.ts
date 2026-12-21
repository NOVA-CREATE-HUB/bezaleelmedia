import { describe, expect, it } from "vitest";

import { firstName, greeting, when, whenAt } from "./format";

const NOW = new Date("2026-12-21T15:30:00Z");

describe("when", () => {
  it("says today and yesterday with the time", () => {
    expect(when("2026-12-21T09:05:00Z", NOW)).toBe("Today, 09:05");
    expect(when("2026-12-20T23:59:00Z", NOW)).toBe("Yesterday, 23:59");
  });

  it("gives the day for older dates, and the year when it differs", () => {
    expect(when("2026-12-03T10:00:00Z", NOW)).toBe("3 Dec");
    expect(when("2025-11-30T10:00:00Z", NOW)).toBe("30 Nov 2025");
  });

  it("is empty for a date it can't read", () => {
    expect(when("not a date", NOW)).toBe("");
  });
});

describe("whenAt", () => {
  it("always gives the time", () => {
    expect(whenAt("2026-12-21T09:05:00Z", NOW)).toBe("Today, 09:05");
    expect(whenAt("2026-12-03T10:00:00Z", NOW)).toBe("3 Dec, 10:00");
    expect(whenAt("2025-11-30T07:15:00Z", NOW)).toBe("30 Nov 2025, 07:15");
    expect(whenAt("nope", NOW)).toBe("");
  });
});

describe("greeting", () => {
  it("follows the time of day in Accra", () => {
    expect(greeting(new Date("2026-12-21T08:00:00Z"))).toBe("Good morning");
    expect(greeting(new Date("2026-12-21T13:00:00Z"))).toBe("Good afternoon");
    expect(greeting(new Date("2026-12-21T19:00:00Z"))).toBe("Good evening");
  });
});

describe("firstName", () => {
  it("uses the first name, or the email when there is no name", () => {
    expect(firstName("Efua Owusu", "efua@x.test")).toBe("Efua");
    expect(firstName("  ", "kojo@x.test")).toBe("kojo");
  });
});
