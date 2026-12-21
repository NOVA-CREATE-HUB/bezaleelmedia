import { expect, test, type Page } from "@playwright/test";

import { expectAccessible, expectNoHorizontalOverflow, openDashboardMenu, signIn, trackPageErrors } from "./helpers";

/*
 * Content and publishing, the judged CMS journey: an Editor writes a
 * project and sends it for review, a Publisher publishes from the review
 * queue (or gets the go-live checklist), and an Editor can't change live
 * work. Data: mock-api/areas/content.mjs (project 1 is a draft with no
 * cover, project 2 and service 2 are in review, project 3 is live).
 */

async function signInAs(page: Page, email: string) {
  await page.goto("/login");
  await signIn(page, email);
  await expect(page).toHaveURL(/\/dashboard\/(editor|publisher|admin)$/);
}

/** The workflow bar's message, after a button press. */
const notice = (page: Page) => page.locator(".dash-success, .auth-error").first();

test("an Editor writes a project and sends it for review", async ({ page }) => {
  const errors = trackPageErrors(page);
  await signInAs(page, "editor@e2e.test");
  await openDashboardMenu(page);
  await page.getByRole("navigation", { name: "Dashboard" }).getByRole("link", { name: "Projects" }).click();
  await expect(page).toHaveURL(/\/dashboard\/content\/projects$/);
  await expect(page.getByRole("heading", { name: "4 projects" })).toBeVisible();
  await expectNoHorizontalOverflow(page);
  await expectAccessible(page);

  await page.getByRole("link", { name: "Drafts" }).click();
  await expect(page.getByRole("heading", { name: "1 project" })).toBeVisible();

  await page.getByRole("link", { name: "New project" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("New project");
  await expect(page.getByRole("button", { name: "Publish" })).toHaveCount(0);

  // A title is needed; the backend's sentence shows by the field.
  await page.getByRole("button", { name: "Create draft" }).click();
  await expect(page.locator("#f-title-error")).toHaveText("This field is required.");

  await page.getByLabel("Title", { exact: true }).fill("Kente Festival Film");
  await page.getByRole("button", { name: "Create draft" }).click();
  await expect(page).toHaveURL(/\/dashboard\/content\/projects\/5\?done=created$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Kente Festival Film");

  await page.getByLabel("Summary", { exact: true }).fill("Two days of drumming, cloth and colour in Bonwire.");
  await page.getByRole("button", { name: "Text block", exact: true }).click();
  await page.getByLabel("Text 1").fill("The weavers started at dawn.\n\nBy noon the square was full.");
  await expect(page.getByText("Unsaved changes")).toBeVisible();
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(notice(page)).toHaveText("Saved.");
  await expect(page.getByLabel("Text 1")).toHaveValue("The weavers started at dawn.\n\nBy noon the square was full.");

  await page.getByRole("button", { name: "Preview" }).click();
  await expect(page.getByRole("link", { name: /Open the preview/ })).toHaveAttribute(
    "href",
    /^\/preview\?content_type=portfolio\.project&token=/,
  );

  await page.getByRole("button", { name: "Send for review" }).click();
  await expect(notice(page)).toContainText("Sent for review.");
  await expect(page.getByRole("region", { name: "Save and publish" }).locator(".status-chip")).toHaveText("In review");
  await expectNoHorizontalOverflow(page);
  await expectAccessible(page);
  errors.expectClean();
});

test("an Editor can read live work but not change it, and has no review queue", async ({ page }) => {
  await signInAs(page, "editor@e2e.test");
  await page.goto("/dashboard/content/projects/3");
  await expect(page.getByText("Only a Publisher can edit live work. Ask a Publisher or unpublish it first.")).toBeVisible();
  await expect(page.getByLabel("Title", { exact: true })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Save changes" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Unpublish" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Delete" })).toHaveCount(0);
  await expectAccessible(page);

  await page.goto("/dashboard/review");
  await expect(page).toHaveURL(/\/dashboard\/editor$/);
});

test("a Publisher publishes and sends back from the review queue", async ({ page }) => {
  const errors = trackPageErrors(page);
  await signInAs(page, "publisher@e2e.test");
  await openDashboardMenu(page);
  await page.getByRole("navigation", { name: "Dashboard" }).getByRole("link", { name: "Review queue" }).click();
  await expect(page).toHaveURL(/\/dashboard\/review$/);
  await expect(page.getByRole("heading", { name: "4 items waiting" })).toBeVisible();
  await expectNoHorizontalOverflow(page);
  await expectAccessible(page);

  await page.getByRole("button", { name: "Publish Accra Fashion Week Livestream" }).click();
  await expect(page.getByRole("status")).toHaveText("Published “Accra Fashion Week Livestream”. It is live on the website now.");
  await expect(page.getByRole("heading", { name: "3 items waiting" })).toBeVisible();

  await page.getByRole("button", { name: "Send back Live Streaming" }).click();
  await page.getByLabel("What needs changing?").fill("Add the camera list, please.");
  await page.getByRole("button", { name: "Send back to draft (Live Streaming)" }).click();
  await expect(page.getByRole("status")).toHaveText("Sent “Live Streaming” back as a draft.");
  await expect(page.getByRole("heading", { name: "2 items waiting" })).toBeVisible();
  errors.expectClean();
});

test("publishing work that isn't ready lists what is missing", async ({ page }) => {
  await signInAs(page, "publisher@e2e.test");
  await page.goto("/dashboard/content/projects/1");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Asante Wedding Film, Kumasi");
  await page.getByRole("button", { name: "Publish" }).click();
  const alert = page.getByRole("alert");
  await expect(alert).toContainText("This can't go live yet. Fix these first:");
  await expect(alert.getByRole("listitem")).toHaveText(["Add a cover image.", "Write a short summary."]);

  // A live project can be taken down again.
  await page.goto("/dashboard/content/projects/3");
  await page.getByRole("button", { name: "Unpublish" }).click();
  await expect(notice(page)).toHaveText("Taken off the website. It is a draft again.");
});

test("a Publisher deletes a client after confirming", async ({ page }) => {
  await signInAs(page, "publisher@e2e.test");
  await page.goto("/dashboard/content/clients");
  await expect(page.getByRole("link", { name: "Status" })).toHaveCount(0);
  await page.getByRole("link", { name: /Volta Fresh Foods/ }).click();
  await expect(page.getByRole("button", { name: "Send for review" })).toHaveCount(0);
  await page.getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("Delete this client for good? This can't be undone.")).toBeVisible();
  await page.getByRole("button", { name: "Yes, delete it" }).click();
  await expect(page).toHaveURL(/\/dashboard\/content\/clients\?deleted=/);
  await expect(page.getByRole("status")).toHaveText("Deleted “Volta Fresh Foods”.");
  await expect(page.getByText("No clients yet: add the first organisation you worked with.")).toBeVisible();
});

test("an unknown content type is a not-found page", async ({ page }) => {
  await signInAs(page, "admin@e2e.test");
  const response = await page.goto("/dashboard/content/posters");
  expect(response?.status()).toBe(404);
});
