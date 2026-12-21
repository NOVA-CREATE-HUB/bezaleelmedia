import { describe, expect, it } from "vitest";

import {
  apiQuery,
  axisNumber,
  duration,
  hours,
  metricValue,
  niceTicks,
  periodHref,
  periodLabel,
  readPeriod,
  share,
  sourceName,
  trend,
} from "./analytics";

const today = new Date("2026-12-21T10:00:00Z");
const read = (q: string) => readPeriod(new URLSearchParams(q), today);

describe("readPeriod", () => {
  it("defaults to the last 30 days with the comparison on", () => {
    expect(read("")).toEqual({ days: 30, from: "2026-11-22", to: "2026-12-21", compare: true, channel: "", device: "" });
  });

  it("takes the presets", () => {
    expect(read("days=7")).toMatchObject({ days: 7, from: "2026-12-15", to: "2026-12-21" });
    expect(read("days=90").from).toBe("2026-09-23");
    expect(read("days=12").days).toBe(30);
  });

  it("takes a custom range, swapping it round and keeping it to a year", () => {
    expect(read("from=2026-12-01&to=2026-12-10")).toMatchObject({ days: null, from: "2026-12-01", to: "2026-12-10" });
    expect(read("from=2026-12-10&to=2026-12-01")).toMatchObject({ from: "2026-12-01", to: "2026-12-10" });
    expect(read("from=2024-01-01&to=2026-12-01").from).toBe("2025-12-01");
    expect(read("from=2026-12-01&to=2027-05-01").to).toBe("2026-12-21");
    expect(read("from=2026-02-31").days).toBe(30);
  });

  it("reads compare, channel and device, ignoring unknown values", () => {
    expect(read("compare=off&channel=social&device=mobile")).toMatchObject({ compare: false, channel: "social", device: "mobile" });
    expect(read("channel=fax&device=watch")).toMatchObject({ channel: "", device: "" });
  });
});

describe("addresses", () => {
  it("builds the backend query", () => {
    expect(apiQuery(read("days=7&device=mobile"), { view: "funnel" })).toBe(
      "from=2026-12-15&to=2026-12-21&compare=true&device=mobile&view=funnel",
    );
  });

  it("builds the page's own links", () => {
    const p = read("days=7&compare=off");
    expect(periodHref(p, { days: 90 })).toBe("/dashboard/analytics?days=90&compare=off");
    expect(periodHref(p, { days: 30, compare: true })).toBe("/dashboard/analytics");
    expect(periodHref(read("from=2026-12-01&to=2026-12-10"), {})).toBe("/dashboard/analytics?from=2026-12-01&to=2026-12-10");
  });

  it("names the period", () => {
    expect(periodLabel(read("days=7"))).toBe("Last 7 days");
    expect(periodLabel(read("from=2026-12-01&to=2026-12-10"))).toBe("1 Dec to 10 Dec 2026");
  });
});

describe("numbers", () => {
  it("formats metrics", () => {
    expect(metricValue("visitors", 12345)).toBe("12,345");
    expect(metricValue("bounce_rate", 41.25)).toBe("41.3%");
    expect(metricValue("conversion_rate", 3)).toBe("3%");
    expect(duration(95)).toBe("1m 35s");
    expect(duration(40)).toBe("40s");
    expect(duration(120)).toBe("2m");
    expect(hours(0.4)).toBe("24 minutes");
    expect(hours(3.5)).toBe("3.5 hours");
    expect(hours(60)).toBe("2.5 days");
  });

  it("says whether a change is good news", () => {
    expect(trend("visitors", 12, 100)).toEqual({ text: "Up 12% on the previous period", tone: "good", arrow: "up" });
    expect(trend("bounce_rate", 5.5, 40)).toMatchObject({ tone: "bad", arrow: "up" });
    expect(trend("bounce_rate", -5, 40)).toMatchObject({ tone: "good", arrow: "down" });
    expect(trend("enquiries", 0, 4)).toMatchObject({ tone: "flat" });
    expect(trend("enquiries", null, 0)).toMatchObject({ text: "None in the previous period" });
    expect(trend("enquiries", null, null)).toBeNull();
  });

  it("picks round axis ticks", () => {
    expect(niceTicks(0)).toEqual([0, 1]);
    expect(niceTicks(87)).toEqual([0, 25, 50, 75, 100]);
    expect(niceTicks(7)).toEqual([0, 2, 4, 6, 8]);
    expect(niceTicks(1300)).toEqual([0, 500, 1000, 1500]);
    expect(axisNumber(20_000, 20_000)).toBe("20K");
    expect(axisNumber(1500, 1500)).toBe("1,500");
  });

  it("sizes bars and names sources", () => {
    expect(share(5, 10)).toBe(50);
    expect(share(5, 0)).toBe(0);
    expect(share(20, 10)).toBe(100);
    expect(sourceName("whatsapp")).toBe("WhatsApp");
    expect(sourceName("pinterest")).toBe("Pinterest");
    expect(sourceName("")).toBe("Not known");
  });
});
