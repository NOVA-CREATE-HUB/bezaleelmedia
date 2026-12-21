import { describe, expect, it } from "vitest";

import { bookingStatus, checkFile, fieldErrors, fileSize, firstError, longDate, money } from "./format";

describe("portal format", () => {
  it("names statuses in the client's words", () => {
    expect(bookingStatus("new")).toBe("Received");
    expect(bookingStatus("quoted")).toBe("Quote sent");
    expect(bookingStatus("odd_one", "Odd")).toBe("Odd");
    expect(bookingStatus("odd_one")).toBe("odd one");
  });

  it("formats dates and money", () => {
    expect(longDate("2027-01-16")).toBe("16 January 2027");
    expect(longDate("")).toBe("");
    expect(longDate("nonsense")).toBe("");
    expect(money("4500.00")).toBe("GH₵ 4,500");
    expect(money("1250.5")).toBe("GH₵ 1,250.50");
    expect(money("x")).toBe("x");
  });

  it("sizes files", () => {
    expect(fileSize(300)).toBe("1 KB");
    expect(fileSize(820 * 1024)).toBe("820 KB");
    expect(fileSize(2.4 * 1024 * 1024)).toBe("2.4 MB");
    expect(fileSize(0)).toBe("");
  });

  it("checks files against the backend's limits", () => {
    expect(checkFile({ name: "brief.pdf", type: "application/pdf", size: 1000 })).toBeNull();
    expect(checkFile({ name: "mood.png", type: "image/png", size: 16 * 1024 * 1024 })).toMatch(/over 15 MB/);
    expect(checkFile({ name: "song.mp3", type: "audio/mpeg", size: 1000 })).toMatch(/can't be added/);
    expect(checkFile({ name: "empty.pdf", type: "application/pdf", size: 0 })).toBe("Choose a file to upload.");
  });

  it("reads DRF error bodies", () => {
    expect(firstError({ body: ["Too short."] }, ["body"])).toBe("Too short.");
    expect(firstError({ detail: "Not allowed." })).toBe("Not allowed.");
    expect(firstError(null)).toBeUndefined();
    expect(fieldErrors({ name: ["Required."], other: ["x"] }, ["name", "email"] as const)).toEqual({ name: "Required." });
  });
});
