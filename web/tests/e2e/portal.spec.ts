import { expect, test, type Page } from "@playwright/test";

import { expectAccessible, expectNoHorizontalOverflow, signIn, trackPageErrors } from "./helpers";

/*
 * The client portal: bookings, one booking (timeline, messages, quote,
 * files), the profile, and the public account pages. Data: mock-api
 * areas/portal.mjs (BZL-2026-0041 quoted with a thread and an open quote,
 * BZL-2026-0012 completed and ready for a review).
 */

async function signInAsClient(page: Page) {
  await page.goto("/login");
  await signIn(page, "customer@e2e.test");
  await expect(page).toHaveURL(/\/account$/);
}

test("a client sees their bookings and opens one", async ({ page }) => {
  const errors = trackPageErrors(page);
  await signInAsClient(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Hello, Ama.");
  const list = page.getByRole("region", { name: "My bookings" });
  await expect(list.getByRole("link", { name: /BZL-2026-/ })).toHaveCount(2);
  await expectNoHorizontalOverflow(page);
  await expectAccessible(page);

  await list.getByRole("link", { name: /Live streaming/ }).click();
  await expect(page).toHaveURL(/\/account\/bookings\/BZL-2026-0041$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Live streaming");
  await expect(page.getByRole("list", { name: "Where your booking is" }).locator("[aria-current=step]")).toContainText("Quoted");
  await expect(page.getByText("Do you need the stream on Facebook")).toBeVisible();
  await expectNoHorizontalOverflow(page);
  await expectAccessible(page);
  errors.expectClean();
});

test("a client messages the team and accepts a quote", async ({ page }) => {
  await signInAsClient(page);
  await page.goto("/account/bookings/BZL-2026-0041");

  await page.getByLabel("Write to the team").fill("Could we start the stream at 9am?");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Sent." })).toBeVisible();
  await expect(page.locator(".portal-thread")).toContainText("Could we start the stream at 9am?");
  await expect(page.getByLabel("Write to the team")).toHaveValue("");

  await page.getByRole("button", { name: "Accept quote" }).click();
  await expect(page.getByText("Your booking is confirmed")).toBeVisible();
  await expect(page.getByText("You accepted this quote.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Accept quote" })).toHaveCount(0);
  await expect(page.locator("[aria-current=step]")).toContainText("Booked");
});

test("a client adds and removes a file", async ({ page }) => {
  await signInAsClient(page);
  await page.goto("/account/bookings/BZL-2026-0041");
  const files = page.getByRole("region", { name: "Your files" });

  await files.getByRole("button", { name: "Upload file" }).click();
  await expect(files.getByText("Choose a file to upload.")).toBeVisible();

  await files.getByLabel("Add a file").setInputFiles({ name: "mood-board.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 mood") });
  await files.getByLabel("What is it? (optional)").fill("Colours we like");
  await files.getByRole("button", { name: "Upload file" }).click();
  await expect(files.getByText("Added mood-board.pdf.")).toBeVisible();
  const remove = files.getByRole("button", { name: "Remove mood-board.pdf" });
  await expect(remove).toBeVisible();
  await expect(files.getByText("Colours we like")).toBeVisible();

  await remove.click();
  await expect(remove).toHaveCount(0);
});

test("a completed booking takes a review that waits for approval", async ({ page }) => {
  await signInAsClient(page);
  await page.goto("/account/bookings/BZL-2026-0012");
  const review = page.getByRole("region", { name: "How did we do?" });
  await review.getByRole("button", { name: "Send review" }).click();
  await expect(review.getByText("at least 20 characters", { exact: false }).first()).toBeVisible();
  await expect(review.getByText("Please agree so we can show your review")).toBeVisible();

  await review.getByLabel("Your review").fill("Beautiful photos, and the team made my parents feel at ease.");
  await review.getByLabel(/may show this review/).check();
  await review.getByRole("button", { name: "Send review" }).click();
  await expect(page.getByRole("region", { name: "Your review" }).getByText("reading it before it goes on the site")).toBeVisible();
});

test("another client's booking is a not-found page", async ({ page }) => {
  await signInAsClient(page);
  const response = await page.goto("/account/bookings/BZL-2026-0099");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("We couldn't find that booking");
  await expectAccessible(page);
});

test("a client edits their profile and sees password errors", async ({ page }) => {
  const errors = trackPageErrors(page);
  await signInAsClient(page);
  await page.getByRole("navigation", { name: "My account" }).getByRole("link", { name: "Profile" }).click();
  await expect(page).toHaveURL(/\/account\/profile$/);
  await expectNoHorizontalOverflow(page);
  await expectAccessible(page);

  await page.getByLabel("Organisation (optional)").fill("Mensah Events");
  await page.getByRole("button", { name: "Save details" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved." })).toBeVisible();
  await expect(page.getByLabel("Organisation (optional)")).toHaveValue("Mensah Events");

  await page.getByLabel("Current password").fill("wrong-password");
  await page.getByLabel("New password", { exact: true }).fill("a-new-password-2026");
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByText("Your current password is incorrect.")).toBeVisible();

  await page.getByRole("button", { name: "Delete my account…" }).click();
  await page.getByRole("button", { name: "Delete my account", exact: true }).click();
  await expect(page.getByText("Type DELETE to confirm.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Keep my account" })).toBeVisible();
  errors.expectClean();
});

test("staff who open the portal go to their dashboard", async ({ page }) => {
  await page.goto("/login");
  await signIn(page, "editor@e2e.test");
  await expect(page).toHaveURL(/\/dashboard\/editor$/);
  await page.goto("/account");
  await expect(page).toHaveURL(/\/dashboard\/editor$/);
  await page.goto("/account/bookings/BZL-2026-0041");
  await expect(page).toHaveURL(/\/dashboard\/editor$/);
});

test("signed out, the portal asks for a sign-in and comes back", async ({ page }) => {
  await page.goto("/account/profile");
  await expect(page).toHaveURL(/\/login\?next=%2Faccount%2Fprofile/);
  await signIn(page, "customer@e2e.test");
  await expect(page).toHaveURL(/\/account\/profile$/);
});

test("sign-up checks the form and then asks for the email link", async ({ page }) => {
  await page.goto("/signup");
  await expectNoHorizontalOverflow(page);
  await expectAccessible(page);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("Enter your name.")).toBeVisible();
  await expect(page.getByLabel("Your name")).toBeFocused();

  await page.getByLabel("Your name").fill("Esi Quaye");
  await page.getByLabel("Email address").fill("esi@example.com");
  await page.getByLabel("Password").fill("12345678");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("This password is entirely numeric.")).toBeVisible();

  await page.getByLabel("Password").fill("a-good-password-2026");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Check your email");
  await expect(page.getByText("esi@example.com")).toBeVisible();
});

test("the email link confirms the address, and a bad one explains", async ({ page }) => {
  await page.goto("/verify-email?token=good-token");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your email is confirmed");
  await expect(page.getByText("We found 2 earlier bookings")).toBeVisible();
  await page.goto("/verify-email?token=old");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("We couldn't confirm your email");
  await expectAccessible(page);
});

test("a forgotten password is reset in two steps", async ({ page }) => {
  await page.goto("/reset-password");
  await expectAccessible(page);
  await page.getByLabel("Email address").fill("customer@e2e.test");
  await page.getByRole("button", { name: "Send the link" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Check your email");

  await page.goto("/reset-password?uid=MQ&token=good-token");
  await page.getByLabel("New password", { exact: true }).fill("another-good-one-26");
  await page.getByLabel("Type it again").fill("another-good-one-27");
  await page.getByRole("button", { name: "Save new password" }).click();
  await expect(page.getByText("The two passwords don't match.")).toBeVisible();
  await page.getByLabel("New password", { exact: true }).fill("another-good-one-26");
  await page.getByLabel("Type it again").fill("another-good-one-26");
  await page.getByRole("button", { name: "Save new password" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Password changed");
});
