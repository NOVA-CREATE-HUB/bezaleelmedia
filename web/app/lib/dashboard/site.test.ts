import { describe, expect, it } from "vitest";

import {
  amountOrNull,
  apiErrors,
  cedis,
  fileSize,
  indentItem,
  localPreviewPath,
  menuProblems,
  moveItem,
  outdentItem,
  removeItem,
  toNodes,
  toWrite,
  updateItem,
} from "./site";

const tree = () =>
  toNodes([
    { label: "Work", page: null, url: "/portfolio", open_in_new_tab: false, children: [] },
    {
      label: "Studio",
      page: 4,
      url: "",
      open_in_new_tab: false,
      children: [{ label: "About", page: null, url: "/about", open_in_new_tab: false }],
    },
    { label: "Book", page: null, url: "/book", open_in_new_tab: false },
  ]);

const labels = (nodes: ReturnType<typeof tree>) =>
  nodes.map((n) => (n.children.length ? `${n.label}(${n.children.map((c) => c.label).join(",")})` : n.label));

describe("menu tree", () => {
  it("moves items within their own level only", () => {
    expect(labels(moveItem(tree(), { top: 0 }, 1))).toEqual(["Studio(About)", "Work", "Book"]);
    expect(labels(moveItem(tree(), { top: 0 }, -1))).toEqual(["Work", "Studio(About)", "Book"]);
    expect(labels(moveItem(tree(), { top: 1, child: 0 }, 1))).toEqual(["Work", "Studio(About)", "Book"]);
  });

  it("nests under the item above and brings items back out after their parent", () => {
    const nested = indentItem(tree(), 2);
    expect(labels(nested)).toEqual(["Work", "Studio(About,Book)"]);
    expect(labels(outdentItem(nested, { top: 1, child: 0 }))).toEqual(["Work", "Studio(Book)", "About"]);
  });

  it("never nests deeper than two levels", () => {
    // Studio has its own links, so it can't go under Work.
    expect(labels(indentItem(tree(), 1))).toEqual(["Work", "Studio(About)", "Book"]);
    expect(labels(indentItem(tree(), 0))).toEqual(["Work", "Studio(About)", "Book"]);
  });

  it("removes and updates items without touching the original", () => {
    const original = tree();
    const changed = updateItem(removeItem(original, { top: 0 }), { top: 0, child: 0 }, { label: "Our story" });
    expect(labels(changed)).toEqual(["Studio(Our story)", "Book"]);
    expect(labels(original)).toEqual(["Work", "Studio(About)", "Book"]);
  });

  it("writes exactly one of page or url", () => {
    const written = toWrite(updateItem(tree(), { top: 1 }, { url: "/left-over" }));
    expect(written[1]).toMatchObject({ label: "Studio", page: 4, url: "" });
    expect(written[1].children[0]).toMatchObject({ page: null, url: "/about", children: [] });
  });

  it("lists problems in plain words", () => {
    const bad = updateItem(updateItem(tree(), { top: 0 }, { url: "portfolio" }), { top: 2 }, { label: " ", url: "" });
    expect(menuProblems(bad)).toEqual([
      "'Work': web addresses start with /, https://, mailto: or tel:.",
      "Every link needs a label.",
      "'An item with no label' needs a page or a web address.",
    ]);
    expect(menuProblems(tree())).toEqual([]);
  });
});

describe("apiErrors", () => {
  it("maps field errors and non-field errors", () => {
    expect(apiErrors(400, { contact_email: ["Enter a valid email address."], non_field_errors: ["Fix these."] })).toEqual({
      contact_email: "Enter a valid email address.",
      form: "Fix these.",
    });
  });
  it("finds messages nested in lists, as menu errors come back", () => {
    expect(apiErrors(400, [{}, { non_field_errors: ["'Home' needs either a page or a URL (not both)."] }])).toEqual({
      form: "'Home' needs either a page or a URL (not both).",
    });
  });
  it("uses the backend's 403 sentence", () => {
    expect(apiErrors(403, { detail: "Only a Publisher can change the homepage." })).toEqual({
      form: "Only a Publisher can change the homepage.",
    });
  });
  it("always says something", () => {
    expect(apiErrors(500, null).form).toBe("Your changes weren't saved. Please try again.");
  });
});

describe("formatting", () => {
  it("shows cedis", () => {
    expect(cedis("12500.00")).toBe("GH₵ 12,500");
    expect(cedis("99.5")).toBe("GH₵ 99.5");
    expect(cedis(null)).toBe("");
  });
  it("reads amounts typed with commas or the symbol", () => {
    expect(amountOrNull("GH₵ 12,500")).toBe("12500");
    expect(amountOrNull("  ")).toBeNull();
  });
  it("shows file sizes", () => {
    expect(fileSize(900)).toBe("900 bytes");
    expect(fileSize(2048)).toBe("2 KB");
    expect(fileSize(3 * 1024 * 1024)).toBe("3.0 MB");
  });
  it("keeps preview links on this site", () => {
    expect(localPreviewPath("http://localhost:5173/preview?content_type=common.homepage&token=abc")).toBe(
      "/preview?content_type=common.homepage&token=abc",
    );
  });
});
