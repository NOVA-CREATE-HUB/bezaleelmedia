import { expect, test } from "@playwright/test";

import { expectAccessible, expectNoHorizontalOverflow, trackPageErrors } from "./helpers";

/*
 * Booking, contact and the journal: the API's own messages reach the right
 * fields, a valid brief comes back with a reference, and stories open.
 */

test("a booking with missing fields shows the API's messages beside each field", async ({ page }) => {
  const errors = trackPageErrors(page);
  await page.goto("/book");
  await page.getByRole("button", { name: "Send my brief" }).click();

  await expect(page.getByRole("alert")).toBeFocused();
  await expect(page.getByText("Please choose the service you're interested in.")).toBeVisible();
  await expect(page.getByText("Please choose a budget range.")).toBeVisible();
  await expect(page.getByText("Tell us a bit more about the project (at least 20 characters).")).toBeVisible();
  await expect(page.getByText("Please agree so we can contact you about your enquiry.")).toBeVisible();
  await expect(page.getByRole("radio", { name: "Photography" })).toHaveAttribute("aria-invalid", "true");
  await expectNoHorizontalOverflow(page);
  await expectAccessible(page);
  errors.expectClean();
});

test("a valid booking is sent and shows its reference", async ({ page }) => {
  await page.goto("/book?service=live-streaming");
  await expect(page.getByRole("radio", { name: "Live streaming" })).toBeChecked();

  await page.getByLabel("Your name").fill("Abena Demo");
  await page.getByLabel("Email address").fill("abena@example.com");
  await page.getByLabel(/Phone or WhatsApp/).fill("024 123 4567");
  await page.getByLabel(/Location/).fill("Accra International Conference Centre");
  await page.getByRole("radio", { name: "GH₵ 15,000 to 40,000" }).check();
  await page.getByLabel("About the project").fill("A two-day summit with a live stream to partners in London and Lagos.");
  await page.getByRole("checkbox", { name: /You can contact me about this enquiry/ }).check();
  await page.getByRole("button", { name: "Send my brief" }).click();

  await expect(page.getByTestId("enquiry-reference")).toHaveText(/^BZL-\d{4}-\d{4}$/);
  await expect(page.getByRole("heading", { name: /Your brief is with us/ })).toBeFocused();
});

test("a bad phone number keeps what was typed and explains the format", async ({ page }) => {
  await page.goto("/book");
  await page.getByLabel("Your name").fill("Kofi Demo");
  await page.getByLabel(/Phone or WhatsApp/).fill("12345");
  await page.getByRole("button", { name: "Send my brief" }).click();
  await expect(page.getByText("Enter a Ghana phone number like 0241234567 or +233241234567.")).toBeVisible();
  await expect(page.getByLabel("Your name")).toHaveValue("Kofi Demo");
});

test("the contact form sends a message", async ({ page }) => {
  await page.goto("/contact");
  await expect(page.getByRole("main").getByRole("link", { name: "hello@bezaleel.example" })).toHaveAttribute("href", "mailto:hello@bezaleel.example");

  await page.getByLabel("Your name").fill("Yaa Demo");
  await page.getByLabel("Email address").fill("yaa@example.com");
  await page.getByLabel("Message", { exact: true }).fill("Do you cover events in Takoradi in March?");
  await page.getByRole("checkbox", { name: "You can reply to me about this message." }).check();
  await page.getByRole("button", { name: "Send message" }).click();

  await expect(page.getByTestId("enquiry-reference")).toHaveText(/^BZL-/);
});

test("a journal story opens from the journal", async ({ page }) => {
  const errors = trackPageErrors(page);
  await page.goto("/journal");
  // Stories after the lead sit in a carousel; bring this one to the centre by its dot if it isn't there.
  const story = page.getByRole("link", { name: /Five things to settle before you go live/ });
  if (!(await story.isVisible())) {
    await page.getByRole("button", { name: /^Story \d+ of \d+: Five things to settle before you go live$/ }).click();
  }
  await story.click();

  await expect(page).toHaveURL(/\/journal\/before-you-go-live$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Five things to settle before you go live");
  await expect(page.getByRole("heading", { name: "1. Two internet lines, always" })).toBeVisible();
  await expectNoHorizontalOverflow(page);
  await expectAccessible(page);
  errors.expectClean();
});

test("an unknown story is a 404", async ({ page }) => {
  const response = await page.goto("/journal/no-such-story");
  expect(response?.status()).toBe(404);
});
