import { expect, test, type Page } from "@playwright/test";

import {
  expectAccessible,
  expectNoHorizontalOverflow,
  isWide,
  openDashboardMenu,
  signIn,
  trackPageErrors,
} from "./helpers";

/*
 * The studio dashboard: each role's overview, the guard that keeps people on
 * their own, the session renewing itself, and the account page. Numbers come
 * from the mock API's dashboard lists (mock-api/server.mjs, CONTENT).
 */

async function signInAs(page: Page, email: string, desk: RegExp) {
  await page.goto("/login");
  await signIn(page, email);
  await expect(page).toHaveURL(desk);
}

const stat = (page: Page, label: string) => page.locator(".stat", { hasText: label }).locator(".stat-value");

test("an Editor's overview starts from their drafts", async ({ page }) => {
  const errors = trackPageErrors(page);
  await signInAs(page, "editor@e2e.test", /\/dashboard\/editor$/);

  await expect(stat(page, "Drafts")).toHaveText("2");
  await expect(stat(page, "In review")).toHaveText("3");
  await expect(stat(page, "Published")).toHaveText("3");
  await expect(stat(page, "Images without alt text")).toHaveText("2");

  const drafts = page.getByRole("region", { name: "Drafts to finish" });
  await expect(drafts.getByText("Asante Wedding Film, Kumasi")).toBeVisible();
  await expect(drafts.getByText("About Bezaleel")).toBeVisible();
  const waiting = page.getByRole("region", { name: "Waiting for a Publisher" });
  await expect(waiting.getByText("Accra Fashion Week Livestream")).toBeVisible();

  // Site settings are an Administrator's.
  await expect(page.getByRole("region", { name: "Site details" })).toHaveCount(0);
  errors.expectClean();
});

test("a Publisher's overview starts from the review queue", async ({ page }) => {
  await signInAs(page, "publisher@e2e.test", /\/dashboard\/publisher$/);

  const queue = page.getByRole("region", { name: "Ready for your review" });
  await expect(queue.getByText("Accra Fashion Week Livestream")).toBeVisible();
  await expect(queue.getByText("Testimonial from Nana Ama Serwaa")).toBeVisible();
  await expect(queue.getByText("In review").first()).toBeVisible();
  const live = page.getByRole("region", { name: "Live on the site" });
  await expect(live.getByText("Volta River Documentary")).toBeVisible();
  await expect(page.getByRole("region", { name: "Site details" })).toHaveCount(0);
});

test("an Administrator also sees the site's details", async ({ page }) => {
  await signInAs(page, "admin@e2e.test", /\/dashboard\/admin$/);

  const site = page.getByRole("region", { name: "Site details" });
  await expect(site.getByText("hello@bezaleel.example")).toBeVisible();
  await expect(site.getByText("Not set")).toBeVisible(); // no WhatsApp number yet
  await expect(page.getByRole("region", { name: "Ready for your review" })).toBeVisible();
});

test("nobody can open another role's overview", async ({ page }) => {
  await signInAs(page, "editor@e2e.test", /\/dashboard\/editor$/);
  await page.goto("/dashboard/admin");
  await expect(page).toHaveURL(/\/dashboard\/editor$/);
  await page.goto("/dashboard/publisher");
  await expect(page).toHaveURL(/\/dashboard\/editor$/);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/dashboard\/editor$/);
});

test("an out-of-date token is renewed without asking the person to sign in again", async ({ page }) => {
  await signInAs(page, "stale@e2e.test", /\/dashboard\/editor$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Abena.");
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Abena.");
});

test("an ended session goes back to sign in, says why, and returns afterwards", async ({ page }) => {
  await page.goto("/login");
  await signIn(page, "gone@e2e.test");
  await expect(page).toHaveURL(/\/login\?next=%2Fdashboard%2Feditor&reason=expired$/);
  await expect(page.getByRole("status")).toContainText("Your session ended");

  await signIn(page, "editor@e2e.test");
  await expect(page).toHaveURL(/\/dashboard\/editor$/);
});

test("the dashboard menu moves between pages and marks the current one", async ({ page }) => {
  await signInAs(page, "editor@e2e.test", /\/dashboard\/editor$/);
  await openDashboardMenu(page);
  const nav = page.getByRole("navigation", { name: "Dashboard" });
  await expect(nav.getByRole("link", { name: "Overview" })).toHaveAttribute("aria-current", "page");
  await nav.getByRole("link", { name: "Account" }).click();
  await expect(page).toHaveURL(/\/dashboard\/account$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your account");
  if (!isWide(page)) await expect(page.locator("#dash-menu")).toBeHidden();
});

test("on phones and tablets the menu closes with Escape and gives focus back", async ({ page }) => {
  test.skip(isWide(page), "the sidebar is always open on wide screens");
  await signInAs(page, "publisher@e2e.test", /\/dashboard\/publisher$/);
  const button = page.getByRole("button", { name: "Menu" });
  await button.click();
  await expect(button).toHaveAttribute("aria-expanded", "true");
  await expectAccessible(page);
  await page.keyboard.press("Escape");
  await expect(page.locator("#dash-menu")).toBeHidden();
  await expect(button).toBeFocused();
});

test("the account page fits every screen and is accessible", async ({ page }) => {
  const errors = trackPageErrors(page);
  await signInAs(page, "admin@e2e.test", /\/dashboard\/admin$/);
  await page.goto("/dashboard/account");
  await expect(page.getByRole("region", { name: "Profile" }).getByText("admin@e2e.test")).toBeVisible();
  await expectNoHorizontalOverflow(page);
  await expectAccessible(page);
  errors.expectClean();
});

test("changing the password explains every mistake, then confirms", async ({ page }) => {
  await signInAs(page, "editor@e2e.test", /\/dashboard\/editor$/);
  await page.goto("/dashboard/account");
  const current = page.getByLabel("Current password");
  const next = page.getByLabel("New password", { exact: true });
  const again = page.getByLabel("Type the new password again");
  const submit = page.getByRole("button", { name: "Change password" });

  await current.fill("wrong-password");
  await next.fill("a-new-studio-pass");
  await again.fill("a-new-studio-pass");
  await submit.click();
  await expect(page.getByText("Your current password is incorrect.")).toBeVisible();
  await expect(current).toBeFocused();

  await current.fill("Bezaleel-e2e-2026!");
  await next.fill("12345");
  await again.fill("12345");
  await submit.click();
  await expect(page.getByText("This password is too short. It must contain at least 8 characters.")).toBeVisible();
  await expect(page.getByText("This password is entirely numeric.")).toBeVisible();
  await expect(next).toBeFocused();

  await current.fill("Bezaleel-e2e-2026!");
  await next.fill("a-new-studio-pass");
  await again.fill("a-different-pass");
  await submit.click();
  await expect(page.getByText("The two new passwords don't match.")).toBeVisible();
  await expectAccessible(page);

  await current.fill("Bezaleel-e2e-2026!");
  await next.fill("a-new-studio-pass");
  await again.fill("a-new-studio-pass");
  await submit.click();
  await expect(page.getByRole("status")).toHaveText("Your password is changed. Use the new one next time you sign in.");
  await expect(current).toHaveValue("");
});

test("an unknown dashboard address is a 404 that keeps the dashboard around it", async ({ page }) => {
  await signInAs(page, "editor@e2e.test", /\/dashboard\/editor$/);
  const response = await page.goto("/dashboard/no-such-page");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Page not found");
  await page.getByRole("link", { name: "Back to your overview" }).click();
  await expect(page).toHaveURL(/\/dashboard\/editor$/);
});
