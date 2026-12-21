import { expect, test, type Page } from "@playwright/test";

import { expectAccessible, expectNoHorizontalOverflow, openDashboardMenu, signIn, trackPageErrors } from "./helpers";

/*
 * The analytics screen at every screen size: headline numbers with their
 * change, the daily chart, insight cards, the period in the address, and
 * CSV downloads for Publishers and up only. Data: mock-api/areas/analytics.mjs.
 */

async function signInAs(page: Page, email: string) {
  await page.goto("/login");
  await signIn(page, email);
  await expect(page).toHaveURL(/\/dashboard\/(editor|publisher|admin)$/);
}

test("a Publisher opens Analytics and reads the numbers, chart and insights", async ({ page }) => {
  const errors = trackPageErrors(page);
  await signInAs(page, "publisher@e2e.test");
  await openDashboardMenu(page);
  await page.getByRole("navigation", { name: "Dashboard" }).getByRole("link", { name: "Analytics" }).click();
  await expect(page).toHaveURL(/\/dashboard\/analytics$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("How the website is doing");
  await expect(page.getByText("Last 30 days, compared with the period before.", { exact: false })).toBeVisible();

  // Headline numbers, each with its change on the period before.
  const stats = page.getByRole("list", { name: "Headline numbers" });
  await expect(stats.getByText("On the site now")).toBeVisible();
  await expect(stats.getByText("Visitors", { exact: true })).toBeVisible();
  await expect(stats.getByText(/on the previous period/).first()).toBeVisible();

  // The daily chart reads out a day, and the arrow keys move through the days.
  const chart = page.getByRole("group", { name: /Visitors each day/ });
  await expect(chart).toBeVisible();
  await expect(page.getByText(/^Busiest day,/)).toBeVisible();
  await chart.focus();
  await page.keyboard.press("Home");
  await expect(page.locator(".ana-readout-day")).not.toContainText("Busiest day");
  await page.getByText("Show the days as a table").click();
  await expect(page.locator(".ana-tableview table tbody tr")).toHaveCount(30);

  // Insights, most urgent first, each naming how urgent it is in words.
  const insights = page.locator("#insights");
  await expect(insights.getByRole("heading", { name: "Most people stop at the budget question" })).toBeVisible();
  await expect(insights.locator(".ana-insight").first()).toContainText("Needs action");

  // The other sections.
  await expect(page.getByRole("heading", { name: "Where visitors come from", level: 2 })).toBeVisible();
  await expect(page.locator("#acquisition .ana-bar-name").filter({ hasText: /^Instagram/ })).toBeVisible();
  await expect(page.locator("#funnel").getByText("Opened the booking form")).toBeVisible();
  await expect(page.locator("#funnel").getByText(/stopped before this step/).first()).toBeVisible();
  await expect(page.locator("#enquiries").getByText("GH₵ 186,500")).toBeVisible();
  await expect(page.locator("#customers").getByText("New accounts")).toBeVisible();

  await expectNoHorizontalOverflow(page);
  await expectAccessible(page);
  errors.expectClean();
});

test("changing the period puts it in the address and reloads the numbers", async ({ page }) => {
  const errors = trackPageErrors(page);
  await signInAs(page, "editor@e2e.test");
  await page.goto("/dashboard/analytics");

  await page.getByRole("navigation", { name: "Period" }).getByRole("link", { name: "7 days" }).click();
  await expect(page).toHaveURL(/\/dashboard\/analytics\?days=7$/);
  await expect(page.getByRole("link", { name: "7 days" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByText(/^Last 7 days/)).toBeVisible();
  await page.getByText("Show the days as a table").click();
  await expect(page.locator(".ana-tableview table tbody tr")).toHaveCount(7);

  // A custom range without the comparison.
  await page.getByLabel("From", { exact: true }).fill("2026-12-01");
  await page.getByLabel("To", { exact: true }).fill("2026-12-10");
  await page.getByLabel("Don't compare").check();
  await page.getByRole("button", { name: "Show" }).click();
  await expect(page).toHaveURL(/from=2026-12-01&to=2026-12-10/);
  await expect(page).toHaveURL(/compare=off/);
  await expect(page.getByText("1 Dec to 10 Dec 2026.", { exact: false })).toBeVisible();
  await expect(page.getByText("The comparison with the previous period is off.")).toBeVisible();
  await expect(page.getByText(/on the previous period/)).toHaveCount(0);

  await expectNoHorizontalOverflow(page);
  errors.expectClean();
});

test("only Publishers and Administrators can download analytics as CSV", async ({ page }) => {
  await signInAs(page, "editor@e2e.test");
  await page.goto("/dashboard/analytics");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("How the website is doing");
  await expect(page.getByRole("link", { name: /Download CSV/ })).toHaveCount(0);
  const refused = await page.request.get("/dashboard/analytics/export?view=overview");
  expect(refused.status()).toBe(403);

  await page.context().clearCookies();
  await signInAs(page, "admin@e2e.test");
  await page.goto("/dashboard/analytics?days=7");
  const link = page.getByRole("link", { name: "Download CSV of overview" });
  await expect(link).toHaveAttribute("href", /^\/dashboard\/analytics\/export\?view=overview&days=7$/);
  const [download] = await Promise.all([page.waitForEvent("download"), link.click()]);
  expect(download.suggestedFilename()).toMatch(/^bezaleel-overview-\d{4}-\d{2}-\d{2}-\d{4}-\d{2}-\d{2}\.csv$/);
});

test("a section that fails shows its own message and the rest still loads", async ({ page }) => {
  await signInAs(page, "publisher@e2e.test");
  // The mock's funnel answers 500 for tablets only (see analytics.mjs).
  await page.goto("/dashboard/analytics?days=30&device=tablet");
  await expect(page.locator("#funnel .ana-failed")).toBeVisible();
  await expect(page.locator("#overview .ana-failed")).toHaveCount(0);
  await expect(page.getByRole("list", { name: "Headline numbers" })).toBeVisible();
});
