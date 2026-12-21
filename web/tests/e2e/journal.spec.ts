import { expect, test, type Page } from "@playwright/test";

import { expectAccessible, expectNoHorizontalOverflow, openDashboardMenu, signIn, trackPageErrors } from "./helpers";

/*
 * Journal posts in the dashboard: an Editor writes a story and sends it for
 * review, and a Publisher puts a waiting one live, after which it is on the
 * public journal. Data: mock-api/areas/content.mjs (posts 1 to 3 are the
 * journal's fixtures, post 4 is a draft with no cover, post 5 is in review).
 */

async function signInAs(page: Page, email: string) {
  await page.goto("/login");
  await signIn(page, email);
  await expect(page).toHaveURL(/\/dashboard\/(editor|publisher|admin)$/);
}

const notice = (page: Page) => page.locator(".dash-success, .auth-error").first();

test("an Editor writes a journal post and sends it for review", async ({ page }) => {
  const errors = trackPageErrors(page);
  await signInAs(page, "editor@e2e.test");
  await openDashboardMenu(page);
  await page.getByRole("navigation", { name: "Dashboard" }).getByRole("link", { name: "Journal" }).click();
  await expect(page).toHaveURL(/\/dashboard\/content\/posts$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Journal posts");
  await expect(page.getByRole("heading", { name: "5 journal posts" })).toBeVisible();
  await expectNoHorizontalOverflow(page);
  await expectAccessible(page);

  await page.getByRole("link", { name: /^Published/ }).first().click();
  await expect(page.getByRole("heading", { name: "3 journal posts" })).toBeVisible();
  await page.getByRole("searchbox").fill("makola");
  await expect(page.getByRole("heading", { name: "1 post" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Behind the cut: A day in Makola/ })).toBeVisible();

  await page.goto("/dashboard/content/posts");
  await page.getByRole("link", { name: "New post" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("New post");
  await expect(page.getByRole("button", { name: "Publish" })).toHaveCount(0);

  await page.getByLabel("Title", { exact: true }).fill("Shooting Chale Wote in Jamestown");
  await page.getByRole("button", { name: "Create draft" }).click();
  await expect(page).toHaveURL(/\/dashboard\/content\/posts\/6\?done=created$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Shooting Chale Wote in Jamestown");

  await page.getByLabel("Excerpt", { exact: true }).fill("Paint, music and a crowd that never stops moving. How we covered three days of it.");
  await page.getByLabel("Category", { exact: true }).selectOption("behind_the_scenes");
  await page.getByLabel("Tags", { exact: true }).fill("festival, Jamestown, street art");
  await page.getByRole("button", { name: "Text block", exact: true }).click();
  await page.getByLabel("Text 1").fill("We started at the lighthouse before sunrise.\n\nBy noon the whole street was painted.");
  await page.getByRole("button", { name: "Choose image" }).first().click();
  await page.getByRole("dialog").getByRole("button", { name: /Durbar dancers, Akuapem/ }).click();
  await expect(page.getByText("Alt text: Chiefs and queen mothers")).toBeVisible();
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(notice(page)).toHaveText("Saved.");

  await page.getByRole("button", { name: "Preview" }).click();
  await expect(page.getByRole("link", { name: /Open the preview/ })).toHaveAttribute("href", /^\/preview\?content_type=blog\.post&token=/);

  await page.getByRole("button", { name: "Send for review" }).click();
  await expect(notice(page)).toContainText("Sent for review.");
  await expect(page.getByRole("region", { name: "Save and publish" }).locator(".status-chip")).toHaveText("In review");
  await expectNoHorizontalOverflow(page);
  await expectAccessible(page);
  errors.expectClean();
});

test("a Publisher publishes a waiting post and it is on the journal", async ({ page }) => {
  const errors = trackPageErrors(page);
  await signInAs(page, "publisher@e2e.test");
  await page.goto("/dashboard/review");
  await expect(page.getByRole("heading", { name: "What to wear for a family shoot in Aburi" })).toBeVisible();

  await page.goto("/dashboard/content/posts?status=in_review");
  await page.getByRole("link", { name: /What to wear for a family shoot in Aburi/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("What to wear for a family shoot in Aburi");
  await page.getByRole("button", { name: "Publish" }).click();
  await expect(notice(page)).toHaveText("Published. It is live on the website now.");

  await page.goto("/journal");
  await page.getByRole("link", { name: /What to wear for a family shoot in Aburi/ }).click();
  await expect(page).toHaveURL(/\/journal\/what-to-wear-family-shoot-aburi$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("What to wear for a family shoot in Aburi");
  await expect(page.getByRole("heading", { name: "Pick a palette, not a uniform" })).toBeVisible();
  errors.expectClean();
});

test("a post that isn't ready lists what is missing before it can go live", async ({ page }) => {
  await signInAs(page, "publisher@e2e.test");
  await page.goto("/dashboard/content/posts/4");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Filming the Odwira durbar in Akropong");
  await page.getByRole("button", { name: "Publish" }).click();
  const alert = page.getByRole("alert");
  await expect(alert).toContainText("This can't go live yet. Fix these first:");
  await expect(alert.getByRole("listitem")).toHaveText(["Add a cover image.", "Write a short excerpt for the journal list."]);

  // A live post can be taken down again.
  await page.goto("/dashboard/content/posts/1");
  await page.getByRole("button", { name: "Unpublish" }).click();
  await expect(notice(page)).toHaveText("Taken off the website. It is a draft again.");
});
