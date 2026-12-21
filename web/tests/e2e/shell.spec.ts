import { expect, test } from "@playwright/test";

import { PUBLIC_PAGES, expectAccessible, expectNoHorizontalOverflow, isWide, trackPageErrors } from "./helpers";

/*
 * The site shell at every screen size: each page loads with one heading,
 * fits the screen, passes accessibility checks and logs no errors; the
 * navigation works by pointer and by keyboard; unknown paths are real 404s.
 */

for (const path of PUBLIC_PAGES) {
  test(`${path} fits the screen, is accessible and has no errors`, async ({ page }) => {
    const errors = trackPageErrors(page);
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);

    await expect(page.locator("h1")).toHaveCount(1);
    await expectNoHorizontalOverflow(page);
    await expectAccessible(page);
    errors.expectClean();
  });
}

test("the home page shows the hero from the CMS", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Stories made with a craftsman's hand.");
  await expect(page.getByRole("link", { name: "Videography and cinematography" })).toBeVisible();
});

test("pages are served with their title and share description in the HTML", async ({ request }) => {
  const html = await (await request.get("/services")).text();
  expect(html).toContain("<title>What we make | Bezaleel Media Production</title>");
  expect(html).toMatch(/<meta property="og:description" content="Film, photography, live streaming/);
});

test("the main menu takes you to a page", async ({ page }) => {
  await page.goto("/");

  if (isWide(page)) {
    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Services" }).click();
  } else {
    await page.getByRole("button", { name: "Menu" }).click();
    const menu = page.locator("#site-menu");
    await expect(menu).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await menu.getByRole("link", { name: /^Services/ }).click();
    await expect(menu).toBeHidden();
  }

  await expect(page).toHaveURL(/\/services$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("What we make");
});

test("the phone and tablet menu works from the keyboard and closes with Escape", async ({ page }) => {
  test.skip(isWide(page), "the inline navigation shows at this size");
  await page.goto("/");

  const button = page.getByRole("button", { name: "Menu" });
  await button.focus();
  await page.keyboard.press("Enter");
  const menu = page.locator("#site-menu");
  await expect(menu).toBeVisible();
  await expect(button).toHaveAttribute("aria-expanded", "true");
  await expectAccessible(page);

  await page.keyboard.press("Tab");
  await expect(menu.getByRole("link").first()).toBeFocused();

  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(button).toHaveAttribute("aria-expanded", "false");
  await expect(button).toBeFocused();
});

test("the skip link jumps past the navigation", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to content" });
  await expect(skip).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("main#main")).toBeFocused();
});

test("an unknown address is a real 404 with a way home", async ({ page }) => {
  const response = await page.goto("/no-such-page");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("This frame is missing");
  await page.getByRole("link", { name: "Back to the home page" }).click();
  await expect(page).toHaveURL(/\/$/);
});
