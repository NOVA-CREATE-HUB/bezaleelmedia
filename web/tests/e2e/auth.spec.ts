import { expect, test } from "@playwright/test";

import {
  expectAccessible,
  expectNoHorizontalOverflow,
  isWide,
  openDashboardMenu,
  signIn,
  trackPageErrors,
} from "./helpers";

/*
 * One sign-in for clients and staff. The account's role decides where it
 * lands: clients in /account, and each staff role on its own dashboard.
 * Logins are the backend's test-mode accounts (mock API).
 */

test("the home page has a Log in button that opens the sign-in page", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Welcome back");
});

test("a client signs in and lands in their account", async ({ page }) => {
  const errors = trackPageErrors(page);
  await page.goto("/login");
  await signIn(page, "customer@e2e.test");

  await expect(page).toHaveURL(/\/account$/);
  await expect(page.getByRole("region", { name: "Hello, Ama." })).toBeVisible();
  await expect(page.getByRole("link", { name: "My bookings" })).toBeVisible();
  await expect(page.getByRole("link", { name: "My account" })).toBeVisible();
  await expectNoHorizontalOverflow(page);
  await expectAccessible(page);
  errors.expectClean();
});

const STAFF = [
  { email: "editor@e2e.test", desk: "/dashboard/editor", role: "Editor", name: "Kojo" },
  { email: "publisher@e2e.test", desk: "/dashboard/publisher", role: "Publisher", name: "Efua" },
  { email: "admin@e2e.test", desk: "/dashboard/admin", role: "Administrator", name: "Yaw" },
];

for (const { email, desk, role, name } of STAFF) {
  test(`an ${role} signs in and lands on the ${role} dashboard`, async ({ page }) => {
    const errors = trackPageErrors(page);
    await page.goto("/login");
    await signIn(page, email);

    await expect(page).toHaveURL(new RegExp(`${desk}$`));
    // The role shows in the badge by the studio name (sidebar, or the top bar on phones).
    await expect(page.getByText(role, { exact: true }).filter({ visible: true }).first()).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toContainText(`${name}.`);
    await expectNoHorizontalOverflow(page);
    await expectAccessible(page);
    errors.expectClean();
  });
}

test("a wrong password says so, keeps the email and clears the password", async ({ page }) => {
  const errors = trackPageErrors(page);
  await page.goto("/login");
  await signIn(page, "editor@e2e.test", "not-the-password");

  await expect(page.getByRole("alert")).toHaveText("Email or password is incorrect.");
  await expect(page.getByRole("alert")).toBeFocused();
  await expect(page.getByLabel("Email address")).toHaveValue("editor@e2e.test");
  await expect(page.getByLabel("Password", { exact: true })).toHaveValue("");
  await expect(page).toHaveURL(/\/login$/);
  await expectNoHorizontalOverflow(page);
  await expectAccessible(page);
  errors.expectClean();
});

test("each empty or malformed field gets its own message", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("Enter your email address.")).toBeVisible();
  await expect(page.getByText("Enter your password.")).toBeVisible();
  await expect(page.getByLabel("Email address")).toBeFocused();
  await expect(page.getByLabel("Email address")).toHaveAccessibleDescription("Enter your email address.");
  await expectAccessible(page);

  await page.getByLabel("Email address").fill("kojo@studio");
  await page.getByLabel("Password", { exact: true }).fill("anything");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("Enter a full email address, like ama@example.com.")).toBeVisible();
  await expect(page.getByText("Enter your password.")).toBeHidden();
});

test("too many attempts and a broken server each get a clear message", async ({ page }) => {
  await page.goto("/login");
  await signIn(page, "throttled@e2e.test");
  await expect(page.getByRole("alert")).toHaveText("Too many requests. Please try again in a few minutes.");

  await signIn(page, "down@e2e.test");
  await expect(page.getByRole("alert")).toHaveText("We couldn't reach the server. Please try again in a moment.");
  await expect(page).toHaveURL(/\/login$/);
});

test("the password can be shown while typing it", async ({ page }) => {
  await page.goto("/login");
  const password = page.getByLabel("Password", { exact: true });
  await password.fill("secret words");
  await expect(password).toHaveAttribute("type", "password");
  await page.getByRole("button", { name: "Show password" }).click();
  await expect(password).toHaveAttribute("type", "text");
  await expect(page.getByRole("button", { name: "Hide password" })).toHaveAttribute("aria-pressed", "true");
});

test("signed-in areas send you to sign in, then on to your own dashboard", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login\?next=%2Fdashboard$/);
  await signIn(page, "editor@e2e.test");
  await expect(page).toHaveURL(/\/dashboard\/editor$/);
});

test("a deep link survives signing in", async ({ page }) => {
  await page.goto("/dashboard/account");
  await expect(page).toHaveURL(/\/login\?next=%2Fdashboard%2Faccount$/);
  await signIn(page, "publisher@e2e.test");
  await expect(page).toHaveURL(/\/dashboard\/account$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your account");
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
  await expect(page).toHaveURL(/\/dashboard\/admin$/);
  await page.goto("/account");
  await expect(page).toHaveURL(/\/dashboard\/admin$/);
});

test("a next address can't send anyone off the site", async ({ page }) => {
  await page.goto("/login?next=https://evil.example/dashboard");
  await signIn(page, "editor@e2e.test");
  await expect(page).toHaveURL(/^http:\/\/localhost:\d+\/dashboard\/editor$/);
});

test("signing out ends the session and says so", async ({ page }) => {
  await page.goto("/login");
  await signIn(page, "publisher@e2e.test");
  await expect(page).toHaveURL(/\/dashboard\/publisher$/);

  await openDashboardMenu(page);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login\?reason=signed-out$/);
  await expect(page.getByRole("status")).toHaveText("You've signed out.");
  await expectAccessible(page);

  await page.goto("/dashboard/publisher");
  await expect(page).toHaveURL(/\/login\?next=/);
});

test("the sign-in cookie can't be read by page scripts", async ({ page }) => {
  await page.goto("/login");
  await signIn(page, "editor@e2e.test");
  await expect(page).toHaveURL(/\/dashboard\/editor$/);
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
