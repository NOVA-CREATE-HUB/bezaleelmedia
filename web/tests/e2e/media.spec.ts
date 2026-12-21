import { expect, test, type Page } from "@playwright/test";

import { expectAccessible, expectNoHorizontalOverflow, openDashboardMenu, signIn, trackPageErrors } from "./helpers";

/*
 * The media library and videos, at every screen size. Data: mock-api
 * areas/media.mjs (14 files, 2 images without alt text; image 1 is a
 * project's cover and image 2 is the main showreel's poster). Every sign-in
 * gets its own copy, so uploads and deletes don't leak between tests.
 */

/** A 1×1 PNG: the mock stores it as is. */
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

async function signInAs(page: Page, email: string) {
  await page.goto("/login");
  await signIn(page, email);
  await expect(page).toHaveURL(/\/dashboard\/(editor|publisher|admin)$/);
}

test("an Editor uploads an image with alt text and sets its focal point", async ({ page }) => {
  const errors = trackPageErrors(page);
  await signInAs(page, "editor@e2e.test");
  await openDashboardMenu(page);
  await page.getByRole("navigation", { name: "Dashboard" }).getByRole("link", { name: "Media" }).click();
  await expect(page).toHaveURL(/\/dashboard\/media$/);
  await expect(page.getByRole("heading", { name: "14 files" })).toBeVisible();
  await expectNoHorizontalOverflow(page);
  await expectAccessible(page);

  await page.getByText("Upload a file").click();
  const upload = page.getByRole("form", { name: "Upload a file" });
  await upload.getByLabel("File").setInputFiles({ name: "first-dance.png", mimeType: "image/png", buffer: PNG });
  await upload.getByLabel("Title").fill("Ofori wedding, first dance");

  // Alt text is asked for before anything is sent.
  await upload.getByRole("button", { name: "Upload" }).click();
  await expect(upload.getByText("Alt text is required so screen-reader users understand the image.")).toBeVisible();

  await upload.getByLabel(/^Alt text/).fill("The couple's first dance under string lights.");
  await upload.getByRole("button", { name: "Upload" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Uploaded “Ofori wedding, first dance”." })).toBeVisible();
  await expect(page.getByRole("heading", { name: "15 files" })).toBeVisible();

  await page.getByRole("link", { name: "Open it to set the focal point" }).click();
  await expect(page).toHaveURL(/\/dashboard\/media\/\d+$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ofori wedding, first dance");

  const focal = page.getByRole("button", { name: /^Focal point/ });
  const box = await focal.boundingBox();
  if (!box) throw new Error("no focal point control");
  await focal.click({ position: { x: box.width * 0.2, y: box.height * 0.8 } });
  await expect(page.getByText("Near the bottom left (20% across, 80% down).")).toBeVisible();
  await focal.press("ArrowRight");
  await expect(page.getByText("Near the bottom left (25% across, 80% down).")).toBeVisible();

  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved." })).toBeVisible();
  await page.reload();
  await expect(page.getByText("Near the bottom left (25% across, 80% down).")).toBeVisible();

  // Editors can't delete; the page says who can.
  await expect(page.getByRole("button", { name: "Delete file" })).toHaveCount(0);
  await expect(page.getByText("Only a Publisher or an Administrator can delete files.")).toBeVisible();
  await expectNoHorizontalOverflow(page);
  await expectAccessible(page);
  errors.expectClean();
});

test("images without alt text are easy to find and fix", async ({ page }) => {
  const errors = trackPageErrors(page);
  await signInAs(page, "editor@e2e.test");
  await page.goto("/dashboard/media");
  await expect(page.getByText("2 images have no alt text yet.")).toBeVisible();
  await page.getByRole("link", { name: "Show them" }).click();
  await expect(page).toHaveURL(/missing_alt=true/);
  await expect(page.getByRole("heading", { name: "2 files" })).toBeVisible();

  await page.getByRole("link", { name: /Untitled upload 0414/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Untitled upload 0414");
  await expect(page.getByText("No alt text", { exact: true })).toBeVisible();
  // Saving without alt text: the server's own sentence, on the field.
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.locator("#alt_text-error")).toHaveText("Alt text is required so screen-reader users understand the image.");

  await page.getByLabel(/^Alt text/).fill("Guests dancing at a wedding reception in Accra.");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved." })).toBeVisible();
  await expect(page.getByText("No alt text", { exact: true })).toHaveCount(0);

  await page.goto("/dashboard/media?missing_alt=true");
  await expect(page.getByRole("heading", { name: "1 file" })).toBeVisible();
  await expect(page.getByText("1 image has no alt text yet.")).toBeVisible();
  errors.expectClean();
});

test("a file in use can't be deleted, and the page says where it is used", async ({ page }) => {
  const errors = trackPageErrors(page);
  await signInAs(page, "publisher@e2e.test");
  await page.goto("/dashboard/media/2");
  await expect(page.getByRole("region", { name: "Where it's used" }).getByRole("link", { name: /Bezaleel showreel 2026/ })).toBeVisible();

  await page.getByLabel("Yes, delete this file for good").check();
  await page.getByRole("button", { name: "Delete file" }).click();
  await expect(page.getByRole("alert")).toContainText("This file is used in 1 place.");
  await expect(page).toHaveURL(/\/dashboard\/media\/2$/);

  // A file nothing uses goes, and the library says so.
  await page.goto("/dashboard/media/3");
  await page.getByLabel("Yes, delete this file for good").check();
  await page.getByRole("button", { name: "Delete file" }).click();
  await expect(page).toHaveURL(/\/dashboard\/media\?deleted=/);
  await expect(page.getByRole("status")).toHaveText("Deleted “Crew on set, Labadi”.");
  await expect(page.getByRole("heading", { name: "13 files" })).toBeVisible();
  errors.expectClean();
});

test("the library filters by type, collection and search", async ({ page }) => {
  await signInAs(page, "editor@e2e.test");
  await page.goto("/dashboard/media");
  const filters = page.getByRole("search", { name: "Filter the library" });
  await filters.getByLabel("Collection").selectOption({ label: "Weddings" });
  await filters.getByRole("button", { name: "Show" }).click();
  await expect(page).toHaveURL(/collection=1/);
  await expect(page.getByRole("heading", { name: "2 files" })).toBeVisible();

  await filters.getByRole("link", { name: "Clear" }).click();
  await expect(page).toHaveURL(/\/dashboard\/media$/);
  await filters.getByText("Documents", { exact: true }).click();
  await filters.getByRole("button", { name: "Show" }).click();
  await expect(page.getByRole("heading", { name: "1 file" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Production brief template/ })).toBeVisible();

  await filters.getByRole("link", { name: "Clear" }).click();
  await expect(page).toHaveURL(/\/dashboard\/media$/);
  await filters.getByLabel("Search").fill("nothing-matches-this");
  await filters.getByRole("button", { name: "Show" }).click();
  await expect(page.getByText("No files match these filters.")).toBeVisible();
});

test("videos: add one to the showreel and change the order", async ({ page }) => {
  const errors = trackPageErrors(page);
  await signInAs(page, "editor@e2e.test");
  await page.goto("/dashboard/videos");
  await expect(page.getByRole("heading", { name: "3 videos" })).toBeVisible();
  await expectNoHorizontalOverflow(page);
  await expectAccessible(page);

  const add = page.getByRole("region", { name: "Add a video" });
  await add.getByLabel("Title").fill("Ofori wedding film");
  await add.getByLabel("YouTube or Vimeo link").fill("https://example.com/not-a-video");
  await add.getByRole("button", { name: "Add video" }).click();
  await expect(add.getByText("Paste a YouTube or Vimeo link, or choose an uploaded video file.")).toBeVisible();

  await add.getByLabel("YouTube or Vimeo link").fill("https://vimeo.com/76979871");
  await add.getByLabel("Poster image").selectOption({ label: "Asante wedding, first dance" });
  await add.getByLabel("Show it on the showreel page").check();
  await add.getByRole("button", { name: "Add video" }).click();
  await expect(page).toHaveURL(/\/dashboard\/videos\/\d+\?added=1$/);
  await expect(page.getByRole("status")).toHaveText("Video added.");
  await expect(page.getByTitle("Ofori wedding film (video player)")).toHaveAttribute("src", "https://player.vimeo.com/video/76979871");
  await expectNoHorizontalOverflow(page);

  await page.getByRole("link", { name: "← All videos" }).click();
  const reel = page.getByRole("region", { name: "Showreel order" });
  await expect(reel.getByRole("listitem")).toHaveCount(3);
  // The main showreel leads; the newest video sits next, until it is moved.
  await expect(reel.getByRole("listitem").nth(1)).toContainText("Ofori wedding film");
  await reel.getByRole("button", { name: "Move Asante wedding film up" }).click();
  await expect(reel.getByRole("status")).toHaveText("Asante wedding film moved up, to number 2 of 3.");
  await expect(reel.getByRole("listitem").nth(1)).toContainText("Asante wedding film");
  await expect(reel.getByRole("button", { name: "Move Bezaleel showreel 2026 up" })).toBeDisabled();
  errors.expectClean();
});
