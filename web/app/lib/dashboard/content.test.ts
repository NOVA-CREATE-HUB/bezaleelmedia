import { describe, expect, it } from "vitest";

import {
  TYPES,
  blankValues,
  editorValues,
  fieldErrors,
  fromEditorBlocks,
  htmlToText,
  imageIdsIn,
  isContentType,
  itemName,
  sourcesOf,
  textToHtml,
  toEditorBlocks,
  toPayload,
} from "./content";

describe("content types", () => {
  it("knows its five types and nothing else", () => {
    expect(isContentType("projects")).toBe(true);
    expect(isContentType("clients")).toBe(true);
    expect(isContentType("posts")).toBe(false);
    expect(isContentType("")).toBe(false);
  });

  it("clients skip the review workflow; testimonials have no public page", () => {
    expect(TYPES.clients.workflow).toBe(false);
    expect(TYPES.testimonials.workflow).toBe(true);
    expect(TYPES.testimonials.preview).toBe(false);
  });

  it("lists the pickers each editor needs", () => {
    expect(sourcesOf(TYPES.projects).sort()).toEqual(["clients", "services", "videos"]);
    expect(sourcesOf(TYPES.testimonials).sort()).toEqual(["clients", "projects"]);
    expect(sourcesOf(TYPES.pages)).toEqual(["videos"]);
    expect(sourcesOf(TYPES.clients)).toEqual([]);
  });

  it("names items for lists", () => {
    expect(itemName(TYPES.projects, { title: " Volta " })).toBe("Volta");
    expect(itemName(TYPES.projects, { title: "" })).toBe("Untitled project");
    expect(itemName(TYPES.testimonials, { author_name: "Ama" })).toBe("Testimonial from Ama");
  });
});

describe("rich text", () => {
  it("turns stored paragraphs into blank-line text and back", () => {
    const html = "<p>First line<br>still first</p><p>Second</p>";
    const text = htmlToText(html);
    expect(text).toBe("First line\nstill first\n\nSecond");
    expect(textToHtml(text)).toBe("<p>First line<br>still first</p>\n<p>Second</p>");
  });

  it("keeps inline tags and leaves lists unwrapped", () => {
    expect(htmlToText('<p>A <a href="https://x.test">link</a></p>')).toBe('A <a href="https://x.test">link</a>');
    expect(textToHtml("<ul><li>One</li></ul>\n\nAfter")).toBe("<ul><li>One</li></ul>\n<p>After</p>");
  });

  it("drops empty paragraphs", () => {
    expect(textToHtml("\n\n  \n\n")).toBe("");
  });
});

describe("blocks", () => {
  it("round-trips the stored shape", () => {
    const stored = [
      { id: "a", type: "heading", value: { text: "Hello", level: 3 } },
      { id: "b", type: "rich_text", value: "<p>Body</p>" },
      { id: "c", type: "image", value: { image: 4, caption: "" } },
      { id: "d", type: "quote", value: { text: "Lovely", attribution: "Ama" } },
    ];
    const editor = toEditorBlocks(stored);
    expect(editor[1]).toEqual({ id: "b", type: "rich_text", value: "Body" });
    expect(fromEditorBlocks(editor)).toEqual(stored);
  });

  it("drops unknown block types and empty text", () => {
    const editor = toEditorBlocks([{ id: "x", type: "carousel", value: {} }, { id: "y", type: "rich_text", value: "" }]);
    expect(editor).toHaveLength(1);
    expect(fromEditorBlocks(editor)).toEqual([]);
  });
});

describe("payloads", () => {
  it("sends only the type's fields, with an empty slug left out", () => {
    const values = { ...blankValues(TYPES.services), title: " Live Streaming ", order: "3", extra: "ignored" };
    const payload = toPayload(TYPES.services, values);
    expect(payload.title).toBe("Live Streaming");
    expect(payload.order).toBe(3);
    expect(payload).not.toHaveProperty("slug");
    expect(payload).not.toHaveProperty("extra");
    expect(payload.seo).toEqual({ title: "", description: "", share_image: null });
  });

  it("cleans relations, gallery rows and credits", () => {
    const values = {
      ...blankValues(TYPES.projects),
      title: "T",
      client: "",
      year: "",
      services: ["2", "x", 5],
      gallery: [{ asset: 9, caption: " c " }, { asset: null, caption: "" }],
      credits: [{ role: "Director", name: "Kojo" }, { role: " ", name: "" }],
    };
    const payload = toPayload(TYPES.projects, values);
    expect(payload.client).toBeNull();
    expect(payload.year).toBeNull();
    expect(payload.services).toEqual([2, 5]);
    expect(payload.gallery).toEqual([{ asset: 9, caption: "c" }]);
    expect(payload.credits).toEqual([{ role: "Director", name: "Kojo" }]);
  });

  it("reads the API's editable shape into the editor", () => {
    const values = editorValues(TYPES.projects, {
      title: "Volta",
      summary: null,
      cover: 7,
      body: [{ id: "g", type: "gallery", value: { images: [8, 9] } }],
      gallery: [{ asset: 10, caption: "" }],
      seo: { title: "S", description: "", share_image: 11 },
    });
    expect(values.title).toBe("Volta");
    expect(values.summary).toBe("");
    expect(imageIdsIn(TYPES.projects, values).sort((a, b) => a - b)).toEqual([7, 8, 9, 10, 11]);
  });
});

describe("errors", () => {
  it("flattens nested and list errors", () => {
    expect(
      fieldErrors({
        title: ["This field is required."],
        seo: { title: ["Ensure this field has no more than 70 characters."] },
        body: ["Block 2: choose an image."],
        gallery: [{}, { asset: ['Invalid pk "99" - object does not exist.'] }],
      }),
    ).toEqual({
      title: "This field is required.",
      "seo.title": "Ensure this field has no more than 70 characters.",
      body: "Block 2: choose an image.",
      gallery: 'Invalid pk "99" - object does not exist.',
    });
  });
});
