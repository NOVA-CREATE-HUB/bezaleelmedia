import { expect, test, type Page } from "@playwright/test";

import { expectAccessible, expectNoHorizontalOverflow, openDashboardMenu, signIn, trackPageErrors } from "./helpers";

/*
 * The Administrator screens, at every screen size: staff accounts (add,
 * change a role, the backend's guards, deactivate) and the activity log
 * (filters, search, pages, links to items). Editors and Publishers can
 * neither see nor open them. Data: mock-api/areas/admin.mjs, kept per
 * sign-in, so each test starts from the same staff and log.
 */

async function signInAs(page: Page, email: string) {
  await page.goto("/login");
  await signIn(page, email);
  await expect(page).toHaveURL(/\/dashboard\/(editor|publisher|admin)$/);
}

async function checkPage(page: Page) {
  await expectNoHorizontalOverflow(page);
  await expectAccessible(page);
}

async function openFromMenu(page: Page, name: string) {
  await openDashboardMenu(page);
  await page.getByRole("navigation", { name: "Dashboard" }).getByRole("link", { name, exact: true }).click();
}

const row = (page: Page, email: string) => page.locator(".staff-row").filter({ hasText: email });

test("an Administrator adds a staff member, with mistakes named per field", async ({ page }) => {
  const errors = trackPageErrors(page);
  await signInAs(page, "admin@e2e.test");
  await openFromMenu(page, "Staff");
  await expect(page).toHaveURL(/\/dashboard\/users$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Staff");
  await expect(page.getByRole("heading", { name: "8 staff accounts" })).toBeVisible();
  await checkPage(page);

  await page.getByRole("button", { name: "Add a staff member" }).click();
  const add = page.locator("#add-staff");
  await expect(add.getByLabel("Full name")).toBeFocused();
  await checkPage(page);

  // The browser asks for the name before anything is sent.
  await add.getByRole("button", { name: "Add and send the email" }).click();
  await expect(add.getByLabel("Full name")).toBeFocused();

  // The server's answer lands on the field it is about.
  await add.getByLabel("Full name").fill("Adjoa Nyarko");
  await add.getByLabel("Email address").fill("editor@e2e.test");
  await add.getByText("Publisher", { exact: true }).click();
  await add.getByRole("button", { name: "Add and send the email" }).click();
  await expect(add.getByText("Someone already uses this email.")).toBeVisible();
  await expect(add.getByLabel("Email address")).toHaveAttribute("aria-invalid", "true");

  await add.getByLabel("Email address").fill("adjoa@bezaleel.example");
  await add.getByRole("button", { name: "Add and send the email" }).click();
  await expect(page.getByRole("status")).toHaveText(
    "Adjoa is added as Publisher. We emailed adjoa@bezaleel.example a link to choose a password.",
  );
  await expect(page.locator("#add-staff")).toBeHidden();
  await expect(page.getByRole("heading", { name: "9 staff accounts" })).toBeVisible();
  const added = row(page, "adjoa@bezaleel.example");
  await expect(added).toContainText("Hasn't signed in yet");
  await expect(added.getByLabel("Role for Adjoa Nyarko")).toHaveValue("publisher");
  errors.expectClean();
});

test("an Administrator changes a role, meets the guards, and deactivates someone", async ({ page }) => {
  const errors = trackPageErrors(page);
  await signInAs(page, "admin@e2e.test");
  await page.goto("/dashboard/users");

  // Your own row can't be changed here.
  const me = row(page, "admin@e2e.test");
  await expect(me).toContainText("Your own access is changed by another Administrator.");
  await expect(me.getByRole("button")).toHaveCount(0);
  await expect(me.getByRole("combobox")).toHaveCount(0);

  const kojo = row(page, "editor@e2e.test");
  await expect(kojo.getByRole("button", { name: "Change role for Kojo Asante" })).toBeDisabled();
  await kojo.getByLabel("Role for Kojo Asante").selectOption("publisher");
  await kojo.getByRole("button", { name: "Change role for Kojo Asante" }).click();
  await expect(kojo.getByRole("status")).toHaveText("Kojo Asante is now Publisher.");
  await expect(kojo.getByLabel("Role for Kojo Asante")).toHaveValue("publisher");

  // The backend keeps one active Administrator; the refusal reads plainly.
  const esi = row(page, "esi@bezaleel.example");
  await esi.getByLabel("Role for Esi Quaye").selectOption("editor");
  await esi.getByRole("button", { name: "Change role for Esi Quaye" }).click();
  await expect(esi.getByRole("alert")).toHaveText(
    "This is the only active Administrator left, so their access can't be removed. Make someone else an Administrator first.",
  );
  await expect(esi.getByRole("alert")).toBeFocused();

  const akosua = row(page, "akosua@bezaleel.example");
  await akosua.getByRole("button", { name: "Deactivate Akosua Frimpong" }).click();
  await expect(akosua).toContainText("Deactivate Akosua Frimpong? They're signed out and can't sign in");
  await akosua.getByRole("button", { name: "Keep active" }).click();
  await expect(akosua.getByText("Active", { exact: true })).toBeVisible();
  await akosua.getByRole("button", { name: "Deactivate Akosua Frimpong" }).click();
  await akosua.getByRole("button", { name: "Yes, deactivate" }).click();
  await expect(akosua.getByRole("status")).toContainText("Akosua Frimpong is deactivated");
  await expect(akosua.getByText("Deactivated", { exact: true })).toBeVisible();
  await expect(akosua.getByRole("button", { name: "Reactivate Akosua Frimpong" })).toBeVisible();
  await checkPage(page);

  await page.getByLabel("Account", { exact: true }).selectOption("false");
  await page.getByRole("button", { name: "Show" }).click();
  await expect(page.getByRole("heading", { name: "2 staff accounts" })).toBeVisible();

  // Search as you type.
  await page.getByRole("link", { name: "Clear" }).click();
  await expect(page.getByRole("heading", { name: "8 staff accounts" })).toBeVisible();
  await page.getByRole("searchbox", { name: "Search" }).fill("quaye");
  await expect(page.getByRole("heading", { name: "1 staff account" })).toBeVisible();
  errors.expectClean();
});

test("an Administrator filters the activity log and opens an item from it", async ({ page }) => {
  const errors = trackPageErrors(page);
  await signInAs(page, "admin@e2e.test");
  await openFromMenu(page, "Activity");
  await expect(page).toHaveURL(/\/dashboard\/activity$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Activity");
  await expect(page.getByRole("heading", { name: "40 changes" })).toBeVisible();
  await expect(page.getByText("Efua Owusu published Wedding at Aburi Gardens")).toBeVisible();
  await checkPage(page);

  await page.getByRole("link", { name: "Older" }).click();
  await expect(page.getByText("Showing 26 to 40")).toBeVisible();
  await page.getByRole("link", { name: "Newer" }).click();
  await expect(page.getByText("Showing 1 to 25")).toBeVisible();

  await page.getByLabel("What they did").selectOption("published");
  await page.getByRole("button", { name: "Show" }).click();
  await expect(page.getByRole("heading", { name: "6 changes" })).toBeVisible();
  await page.getByLabel("Item").selectOption("project");
  await page.getByLabel("Who").selectOption({ label: "Efua Owusu" });
  await page.getByRole("button", { name: "Show" }).click();
  await expect(page.getByRole("heading", { name: "2 changes" })).toBeVisible();
  await expect(page).toHaveURL(/action=published/);

  await page.getByRole("link", { name: "Clear" }).click();
  await expect(page.getByRole("heading", { name: "40 changes" })).toBeVisible();
  await page.getByLabel("From").fill("2026-12-19");
  await page.getByLabel("To").fill("2026-12-19");
  await page.getByRole("button", { name: "Show" }).click();
  await expect(page.getByRole("heading", { name: "4 changes" })).toBeVisible();

  await page.getByRole("link", { name: "Clear" }).click();
  await expect(page.getByRole("heading", { name: "40 changes" })).toBeVisible();
  await page.getByLabel("Search").fill("price guide");
  await expect(page.getByRole("heading", { name: "1 change" })).toBeVisible();
  await expect(page.getByText("Service · Needs a price guide")).toBeVisible();

  await page.getByRole("link", { name: "Clear" }).click();
  await expect(page.getByRole("heading", { name: "40 changes" })).toBeVisible();
  await page.getByRole("link", { name: "BZL-2026-0004" }).click();
  await expect(page).toHaveURL(/\/dashboard\/enquiries\/4$/);
  errors.expectClean();
});

for (const email of ["editor@e2e.test", "publisher@e2e.test"]) {
  test(`${email.split("@")[0]}s can't see or open the staff and activity screens`, async ({ page }) => {
    await signInAs(page, email);
    const desk = email.startsWith("editor") ? /\/dashboard\/editor$/ : /\/dashboard\/publisher$/;
    await openDashboardMenu(page);
    const nav = page.getByRole("navigation", { name: "Dashboard" });
    await expect(nav.getByRole("link", { name: "Menus" })).toBeVisible();
    for (const name of ["Staff", "Activity"]) {
      await expect(nav.getByRole("link", { name, exact: true })).toHaveCount(0);
    }
    for (const path of ["/dashboard/users", "/dashboard/activity", "/dashboard/activity?action=published"]) {
      await page.goto(path);
      await expect(page).toHaveURL(desk);
    }
  });
}
