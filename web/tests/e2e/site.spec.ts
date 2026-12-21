import { expect, test, type Page } from "@playwright/test";

import { expectAccessible, expectNoHorizontalOverflow, openDashboardMenu, signIn, trackPageErrors } from "./helpers";

/*
 * The site screens and the enquiry conversation, at every screen size:
 * Publishers edit the homepage and menus, Administrators the settings and
 * budget bands, Editors are kept to what their role allows, and staff talk
 * to a client and send a quote. Data: mock-api/areas/site.mjs (enquiry 6 and
 * 2 were booked from client accounts; 4 and 5 are guests).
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

/** A date a few weeks ahead, as the date field takes it. */
function future(days = 30) {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
}

test("a Publisher changes the homepage, and it says so straight away", async ({ page }) => {
  const errors = trackPageErrors(page);
  await signInAs(page, "publisher@e2e.test");
  await openDashboardMenu(page);
  await page.getByRole("navigation", { name: "Dashboard" }).getByRole("link", { name: "Homepage" }).click();
  await expect(page).toHaveURL(/\/dashboard\/home$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Homepage");
  await expect(page.getByLabel("Heading", { exact: true })).toHaveValue("Stories told with light and motion");
  await checkPage(page);

  await page.getByLabel("Heading", { exact: true }).fill("");
  await page.getByRole("button", { name: "Save and put live" }).click();
  // The browser asks for the heading before anything is sent.
  await expect(page.getByLabel("Heading", { exact: true })).toBeFocused();

  await page.getByLabel("Heading", { exact: true }).fill("Films and photographs made in Accra");
  await page.getByLabel("Line under the heading").fill("Weddings, launches and live broadcasts.");
  await page.getByRole("button", { name: "Save and put live" }).click();
  await expect(page.getByRole("status")).toHaveText("Homepage saved. It's live on the website now.");
  await expect(page.getByRole("status")).toBeFocused();

  await page.reload();
  await expect(page.getByLabel("Heading", { exact: true })).toHaveValue("Films and photographs made in Accra");
  await expect(page.getByText(/Last changed .* by Efua Owusu/)).toBeVisible();

  await page.getByRole("button", { name: "Preview the saved homepage" }).click();
  const preview = page.getByRole("link", { name: /Open the preview/ });
  await expect(preview).toHaveAttribute("href", /^\/preview\?content_type=common\.homepage&token=/);
  errors.expectClean();
});

test("a Publisher builds a menu with a nested link, and mistakes are named before saving", async ({ page }) => {
  const errors = trackPageErrors(page);
  await signInAs(page, "publisher@e2e.test");
  await page.goto("/dashboard/menus");
  const main = page.getByRole("region", { name: "Main menu" });
  await expect(main.getByText("3 links")).toBeVisible();
  await expect(main.getByRole("list", { name: "Links under Services" }).getByLabel("Label")).toHaveValue("Live streaming");
  await checkPage(page);

  // The editor works in the browser, so wait until its first click takes.
  await expect(async () => {
    await main.getByRole("button", { name: "Add a link" }).click();
    await expect(main.getByText("4 links")).toBeVisible({ timeout: 1_000 });
  }).toPass();
  const added = main.getByLabel("Label").last();
  await added.fill("Showreel");
  await main.getByLabel("Web address").last().fill("showreel");
  await main.getByRole("button", { name: "Save menu" }).click();
  await expect(main.getByRole("alert")).toContainText("'Showreel': web addresses start with /, https://, mailto: or tel:.");

  await main.getByLabel("Web address").last().fill("/showreel");
  await main.getByRole("button", { name: "Nest: put Showreel under the link above" }).click();
  await expect(main.getByRole("list", { name: "Links under About" }).getByLabel("Label")).toHaveValue("Showreel");
  await expect(main.getByRole("button", { name: "Up: move Work up" })).toBeDisabled();
  await main.getByRole("button", { name: "Down: move Work down" }).click();
  await main.getByRole("button", { name: "Save menu" }).click();
  await expect(main.getByRole("status")).toHaveText("Main menu saved. The website uses it now.");

  await page.reload();
  await expect(main.getByLabel("Label").first()).toHaveValue("Services");
  await expect(main.getByRole("list", { name: "Links under About" }).getByLabel("Label")).toHaveValue("Showreel");

  // The nested link comes back out, and is removed.
  await main.getByRole("button", { name: "Move out: bring Showreel back to the top level" }).click();
  await main.getByRole("button", { name: "Remove Showreel" }).click();
  await main.getByRole("button", { name: "Save menu" }).click();
  await expect(main.getByRole("status")).toBeVisible();
  await expect(main.getByText("3 links")).toBeVisible();
  errors.expectClean();
});

test("an Administrator changes the settings and the budget bands", async ({ page }) => {
  const errors = trackPageErrors(page);
  await signInAs(page, "admin@e2e.test");
  await openDashboardMenu(page);
  await page.getByRole("navigation", { name: "Dashboard" }).getByRole("link", { name: "Settings" }).click();
  await expect(page).toHaveURL(/\/dashboard\/settings$/);
  await checkPage(page);

  await page.getByLabel("Instagram").fill("instagram.com/bezaleel");
  // Not a full address: the browser's own check stops it first, so send it through the API's check too.
  await page.getByLabel("Instagram").evaluate((el) => el.setAttribute("type", "text"));
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByRole("alert")).toContainText("Some details need fixing");
  await expect(page.getByLabel("Instagram")).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByText("Enter a valid URL.")).toBeVisible();

  await page.getByLabel("Instagram").fill("https://instagram.com/bezaleelmedia");
  await page.getByLabel("Tagline").fill("Stories made in Accra");
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByRole("status")).toHaveText("Settings saved. The website shows them now.");
  await page.reload();
  await expect(page.getByLabel("Tagline")).toHaveValue("Stories made in Accra");

  await page.goto("/dashboard/budget-bands");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Budget bands");
  await checkPage(page);
  await page.getByLabel("Version name").last().fill("2027 price list");
  await page.getByRole("button", { name: "Make the version" }).click();
  await expect(page.getByRole("status")).toHaveText("Version made. Add its bands above.");

  const version = page.getByRole("region", { name: "2027 price list" });
  await version.getByRole("button", { name: "Add a band" }).click();
  await version.getByLabel("From (GH₵)").fill("8000");
  await version.getByLabel("Up to (GH₵)").fill("6000");
  await version.getByRole("button", { name: "Save", exact: true }).click();
  await expect(version.getByRole("alert")).toContainText("The maximum must be more than the minimum.");
  await version.getByLabel("From (GH₵)").fill("");
  await expect(version.getByText("Visitors see: Under GH₵ 6,000")).toBeVisible();
  await version.getByRole("button", { name: "Save", exact: true }).click();
  await expect(version.getByRole("status")).toHaveText("Saved.");
  await version.getByRole("button", { name: "Use on the booking form" }).click();
  await expect(version.getByRole("status")).toHaveText("2027 price list is now the price list on the booking form.");
  await expect(version.getByText("On the booking form", { exact: true })).toBeVisible();
  await expect(version.getByRole("button", { name: "Use on the booking form" })).toHaveCount(0);
  errors.expectClean();
});

test("Editors only see the screens their role can use", async ({ page }) => {
  await signInAs(page, "editor@e2e.test");
  await openDashboardMenu(page);
  const nav = page.getByRole("navigation", { name: "Dashboard" });
  await expect(nav.getByRole("link", { name: "Menus" })).toBeVisible();
  for (const name of ["Homepage", "Settings", "Budget bands", "Customers"]) {
    await expect(nav.getByRole("link", { name })).toHaveCount(0);
  }
  for (const path of ["/dashboard/home", "/dashboard/settings", "/dashboard/budget-bands", "/dashboard/customers"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/dashboard\/editor$/);
  }
  await page.goto("/dashboard/menus");
  await expect(page.getByText("Only a Publisher can change them.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Save menu" })).toHaveCount(0);
  await checkPage(page);
});

test("a Publisher sees customers and their bookings", async ({ page }) => {
  await signInAs(page, "publisher@e2e.test");
  await page.goto("/dashboard/customers");
  await expect(page.getByRole("heading", { name: "2 customers" })).toBeVisible();
  await checkPage(page);
  await page.getByLabel("Search").fill("christ temple");
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page.getByRole("heading", { name: "1 customer" })).toBeVisible();
  await page.getByRole("link", { name: /BZL-2026-0006/ }).click();
  await expect(page).toHaveURL(/\/dashboard\/enquiries\/6$/);
});

test("staff talk to a client, keep private notes and send a quote", async ({ page }) => {
  const errors = trackPageErrors(page);
  await signInAs(page, "publisher@e2e.test");
  await page.goto("/dashboard/enquiries/6");
  const conversation = page.getByRole("region", { name: "Conversation" });
  await expect(conversation.getByText("can you also send the stream to our church's website?")).toBeVisible();
  await expect(conversation.getByText("Private note, only staff see it").first()).toBeVisible();
  await checkPage(page);

  await conversation.getByLabel("Message to Akosua Frimpong").fill("Yes, we can embed it on your website too.");
  await conversation.getByRole("button", { name: "Send the message" }).click();
  await expect(conversation.getByRole("status")).toHaveText("Message sent.");
  await expect(conversation.getByRole("listitem").last()).toContainText("Yes, we can embed it on your website too.");

  await conversation.getByLabel("Private note, only staff see it").check();
  await conversation.getByLabel("Private note for the team").fill("Quote two cameras plus the website embed.");
  await conversation.getByRole("button", { name: "Add the note" }).click();
  await expect(conversation.getByRole("status")).toHaveText("Note added for the team.");
  await expect(conversation.locator(".bubble[data-internal]").last()).toContainText("Quote two cameras");

  const quotes = page.getByRole("region", { name: "Quotes" });
  await quotes.getByLabel("Amount (GH₵)").fill("0");
  await quotes.getByLabel("Valid until").fill(future());
  await quotes.getByLabel("What the quote covers").fill("Two-camera livestream with a website embed.");
  await quotes.getByRole("button", { name: "Send the quote" }).click();
  await expect(quotes.getByText("Enter an amount above zero.")).toBeVisible();
  await quotes.getByLabel("Amount (GH₵)").fill("GH₵ 21,500");
  await quotes.getByRole("button", { name: "Send the quote" }).click();
  await expect(quotes.getByRole("status")).toHaveText("Quote sent to the client.");
  await expect(quotes.getByText("GH₵ 21,500")).toBeVisible();

  page.once("dialog", (d) => d.accept());
  await quotes.getByRole("button", { name: "Withdraw" }).click();
  await expect(quotes.getByRole("status")).toHaveText("Quote withdrawn.");
  await expect(quotes.getByText("Withdrawn", { exact: true })).toBeVisible();
  errors.expectClean();
});

test("guests can't read messages, and Editors can't send quotes", async ({ page }) => {
  await signInAs(page, "editor@e2e.test");
  await page.goto("/dashboard/enquiries/5");
  const conversation = page.getByRole("region", { name: "Conversation" });
  await expect(conversation.getByText(/booked without an account/)).toBeVisible();
  await expect(conversation.getByLabel("Private note, only staff see it")).toBeChecked();
  await expect(conversation.getByLabel("Private note, only staff see it")).toBeDisabled();
  await expect(page.getByRole("region", { name: "Quotes" }).getByText("Only a Publisher can send quotes.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Send the quote" })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Files from the client" }).getByText("No files yet.", { exact: false })).toBeVisible();
  await checkPage(page);
});
