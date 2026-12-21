import { expect, test, type Page } from "@playwright/test";

import { expectAccessible, expectNoHorizontalOverflow, isWide, trackPageErrors } from "./helpers";

/*
 * One sign-in for clients and staff. The account's role decides where it
 * lands: clients in /account, Editors, Publishers and Administrators in
 * /dashboard. Logins are the backend's test-mode accounts (mock API).
 */

const PASSWORD = "Bezaleel-e2e-2026!";

async function signIn(page: Page, email: string, password = PASSWORD) {
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

test("the home page has a Log in button that opens the sign-in page", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Welcome back");
});

const LANDINGS = [
  { email: "customer@e2e.test", area: "/account", role: "Client", link: "My account" },
  { email: "editor@e2e.test", area: "/dashboard", role: "Editor", link: "Dashboard" },
  { email: "publisher@e2e.test", area: "/dashboard", role: "Publisher", link: "Dashboard" },
  { email: "admin@e2e.test", area: "/dashboard", role: "Administrator", link: "Dashboard" },
];

for (const { email, area, role, link } of LANDINGS) {
  test(`${role} signs in and lands in ${area}`, async ({ page }) => {
    const errors = trackPageErrors(page);
    await page.goto("/login");
    await signIn(page, email);

    await expect(page).toHaveURL(new RegExp(`${area}$`));
    await expect(page.getByText(role, { exact: true })).toBeVisible();
    await expect(page.getByText(email)).toBeVisible();
    await expect(page.getByRole("link", { name: link })).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await expectAccessible(page);
    errors.expectClean();
  });
}

test("a wrong password says so and keeps the email", async ({ page }) => {
  const errors = trackPageErrors(page);
  await page.goto("/login");
  await signIn(page, "editor@e2e.test", "not-the-password");

  await expect(page.getByRole("alert")).toHaveText("Email or password is incorrect.");
  await expect(page.getByRole("alert")).toBeFocused();
  await expect(page.getByLabel("Email address")).toHaveValue("editor@e2e.test");
  await expect(page).toHaveURL(/\/login$/);
  await expectNoHorizontalOverflow(page);
  await expectAccessible(page);
  errors.expectClean();
});

test("signed-in areas send you to sign in, then back where you were going", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login\?next=%2Fdashboard$/);
  await signIn(page, "editor@e2e.test");
  await expect(page).toHaveURL(/\/dashboard$/);
});

test("a client can't open the dashboard, and staff can't open the client area", async ({ page }) => {
  await page.goto("/login");
  await signIn(page, "customer@e2e.test");
  await expect(page).toHaveURL(/\/account$/);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/account$/);

  await page.context().clearCookies();
  await page.goto("/login");
  await signIn(page, "admin@e2e.test");
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goto("/account");
  await expect(page).toHaveURL(/\/dashboard$/);
});

test("a next address can't send anyone off the site", async ({ page }) => {
  await page.goto("/login?next=https://evil.example/dashboard");
  await signIn(page, "editor@e2e.test");
  await expect(page).toHaveURL(/^http:\/\/localhost:\d+\/dashboard$/);
});

test("signing out ends the session", async ({ page }) => {
  await page.goto("/login");
  await signIn(page, "publisher@e2e.test");
  await expect(page).toHaveURL(/\/dashboard$/);

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("link", { name: "Log in" })).toBeVisible();

  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login\?next=/);
});

test("the sign-in cookie can't be read by page scripts", async ({ page }) => {
  await page.goto("/login");
  await signIn(page, "editor@e2e.test");
  await expect(page).toHaveURL(/\/dashboard$/);
  expect(await page.evaluate(() => document.cookie)).not.toContain("bz_session");
  const cookie = (await page.context().cookies()).find((c) => c.name === "bz_session");
  expect(cookie?.httpOnly).toBe(true);
  expect(cookie?.sameSite).toBe("Lax");
});

test("the header's account links fit beside the booking button", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Log in" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Book a project" }).first()).toBeVisible();
  if (!isWide(page)) await expectNoHorizontalOverflow(page);
});
