import { expect, test } from "@playwright/test";

import { expectAccessible, expectNoHorizontalOverflow, trackPageErrors } from "./helpers";

/*
 * The work pages: the portfolio filters by medium and service, a project
 * opens on its own page, and videos load only when someone presses play.
 * Counts come from mock-api/fixtures/projects.json.
 */

test("the portfolio filters by medium and by service", async ({ page }) => {
  await page.goto("/portfolio");
  const filters = page.getByRole("navigation", { name: "Filter the work" });
  await expect(page.getByText("12 projects")).toBeVisible();

  await filters.getByRole("link", { name: "Film", exact: true }).click();
  await expect(page).toHaveURL(/\?medium=video$/);
  await expect(page.getByText("5 projects")).toBeVisible();
  await expect(filters.getByRole("link", { name: "Film", exact: true })).toHaveAttribute("aria-current", "page");

  await filters.getByRole("link", { name: "Documentaries" }).click();
  await expect(page).toHaveURL(/medium=video&service=documentaries/);
  await expect(page.getByText("1 project", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: /A day in Makola/ })).toBeVisible();

  await filters.getByRole("link", { name: "Photography", exact: true }).first().click();
  await expect(page.getByText("Nothing here yet.")).toBeVisible();
  await page.getByRole("link", { name: "See all work" }).click();
  await expect(page.getByText("12 projects")).toBeVisible();
});

test("an unknown filter value shows all the work instead of an error", async ({ page }) => {
  const response = await page.goto("/portfolio?medium=hologram&service=Not%20A%20Slug");
  expect(response?.status()).toBe(200);
  await expect(page.getByText("12 projects")).toBeVisible();
});

test("a project opens on its own page, which fits the screen and is accessible", async ({ page }) => {
  const errors = trackPageErrors(page);
  await page.goto("/portfolio");
  await page.getByRole("link", { name: /A day in Makola/ }).click();
  await expect(page).toHaveURL(/\/portfolio\/a-day-in-makola$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("A day in Makola");
  await expect(page.getByRole("link", { name: "Documentaries" }).first()).toBeVisible();
  await expect(page.getByText("Editor and colourist")).toBeVisible();
  await expectNoHorizontalOverflow(page);
  await expectAccessible(page);
  errors.expectClean();
});

test("an unknown project is a 404", async ({ page }) => {
  const response = await page.goto("/portfolio/no-such-project");
  expect(response?.status()).toBe(404);
});

test("gallery photos open full size and close with Escape", async ({ page }) => {
  await page.goto("/portfolio/ama-and-kojo-kente-wedding");
  const photos = page.getByRole("button", { name: /Open photo 1 of/ });
  test.skip((await photos.count()) === 0, "no demo photos in the fixtures yet");
  await photos.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Close" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(photos).toBeFocused();
});

test("the showreel loads its player only after pressing play", async ({ page }) => {
  await page.goto("/showreel");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Showreel");
  await expect(page.locator("video, iframe")).toHaveCount(0);
  await page.getByRole("button", { name: /Play Showreel 2026/ }).click();
  await expect(page.locator("video, iframe")).toHaveCount(1);
});
