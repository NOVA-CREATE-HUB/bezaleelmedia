import { readFile } from "node:fs/promises";

import { expect, test, type Page } from "@playwright/test";

import { expectAccessible, expectNoHorizontalOverflow, openDashboardMenu, signIn, trackPageErrors } from "./helpers";

/*
 * The enquiries inbox, for every staff role: the overview card, the list
 * with its filters, one enquiry with status, assignee and notes, and the
 * export that only Publishers and Administrators get. Data: mock-api
 * ENQUIRIES (3 new, 1 in progress, 1 quoted, 1 completed).
 */

async function signInAs(page: Page, email: string) {
  await page.goto("/login");
  await signIn(page, email);
  await expect(page).toHaveURL(/\/dashboard\/(editor|publisher|admin)$/);
}

test("every overview shows the new enquiries and opens one", async ({ page }) => {
  await signInAs(page, "editor@e2e.test");
  const card = page.getByRole("region", { name: "New enquiries" });
  await expect(card.getByText("1 in progress · 4 received this week")).toBeVisible();
  await card.getByRole("link", { name: /Akosua Frimpong/ }).click();
  await expect(page).toHaveURL(/\/dashboard\/enquiries\/6$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Akosua Frimpong");
});

test("the inbox lists, filters and searches enquiries", async ({ page }) => {
  const errors = trackPageErrors(page);
  await signInAs(page, "editor@e2e.test");
  await openDashboardMenu(page);
  await page.getByRole("navigation", { name: "Dashboard" }).getByRole("link", { name: "Enquiries" }).click();
  await expect(page).toHaveURL(/\/dashboard\/enquiries$/);
  await expect(page.getByRole("heading", { name: "6 enquiries" })).toBeVisible();
  await expectNoHorizontalOverflow(page);
  await expectAccessible(page);

  await page.getByLabel("Status").selectOption("new");
  await page.getByRole("button", { name: "Show" }).click();
  await expect(page).toHaveURL(/status=new/);
  await expect(page.getByRole("heading", { name: "3 enquiries" })).toBeVisible();

  await page.getByRole("link", { name: "Clear" }).click();
  await expect(page).toHaveURL(/\/dashboard\/enquiries$/);
  await expect(page.getByRole("heading", { name: "6 enquiries" })).toBeVisible();
  await expect(page.getByLabel("Status")).toHaveValue("");
  await page.getByLabel("Search").fill("cocoa");
  await page.getByRole("button", { name: "Show" }).click();
  await expect(page.getByRole("heading", { name: "1 enquiry" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Kofi Owusu/ })).toContainText("With Efua Owusu");

  await page.getByLabel("Search").fill("nobody-matches-this");
  await page.getByRole("button", { name: "Show" }).click();
  await expect(page.getByText("No enquiries match these filters.")).toBeVisible();
  errors.expectClean();
});

test("an enquiry can be picked up, moved on and noted, and it stays saved", async ({ page }) => {
  const errors = trackPageErrors(page);
  await signInAs(page, "editor@e2e.test");
  await page.goto("/dashboard/enquiries/5");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ebo Quansah");
  await expect(page.getByRole("region", { name: "What they sent" }).getByText("Wedding film for March.")).toBeVisible();
  await expectNoHorizontalOverflow(page);
  await expectAccessible(page);

  await page.getByLabel("Status").selectOption("in_progress");
  await page.getByLabel("Who has it").selectOption({ label: "Me (Kojo Asante)" });
  await page.getByLabel("Notes for the team").fill("Called Ebo. Wants a quote for two cameras.");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("status")).toHaveText("Saved.");

  await page.reload();
  await expect(page.getByLabel("Status")).toHaveValue("in_progress");
  await expect(page.getByLabel("Who has it")).toHaveValue("2");
  await expect(page.getByLabel("Notes for the team")).toHaveValue("Called Ebo. Wants a quote for two cameras.");

  await page.getByRole("link", { name: "← All enquiries" }).click();
  await expect(page.getByRole("link", { name: /Ebo Quansah/ })).toContainText("With Kojo Asante");
  errors.expectClean();
});

test("Editors can't export enquiries; the button isn't there and the address refuses", async ({ page }) => {
  await signInAs(page, "editor@e2e.test");
  await page.goto("/dashboard/enquiries");
  await expect(page.getByRole("link", { name: "Export CSV" })).toHaveCount(0);
  const response = await page.request.get("/dashboard/enquiries/export?format=csv");
  expect(response.status()).toBe(403);
  expect(await response.text()).toContain("Your role can't export enquiries.");
});

for (const email of ["publisher@e2e.test", "admin@e2e.test"]) {
  test(`${email.split("@")[0]} exports the filtered inbox`, async ({ page }) => {
    await signInAs(page, email);
    await page.goto("/dashboard/enquiries?status=new");
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("link", { name: "Export CSV" }).click(),
    ]);
    expect(download.suggestedFilename()).toBe("enquiries-2026-12-21.csv");
    const csv = await readFile((await download.path()) ?? "", "utf8");
    expect(csv.split("\n")).toHaveLength(4); // the header and the 3 new ones
    expect(csv).toContain("BZL-2026-0006,Akosua Frimpong");
  });
}

test("an enquiry that doesn't exist is a 404 inside the dashboard", async ({ page }) => {
  await signInAs(page, "publisher@e2e.test");
  const response = await page.goto("/dashboard/enquiries/999");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Page not found");
});
