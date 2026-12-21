import { expect, test } from "@playwright/test";

import { expectAccessible, expectNoHorizontalOverflow, trackPageErrors } from "./helpers";

/*
 * Service detail, About and Clients, from the mock API's fixtures, at every
 * screen size.
 */

test("a service opens from the services list with its work and quotes", async ({ page }) => {
  const errors = trackPageErrors(page);
  await page.goto("/services");
  await page.getByRole("link", { name: /Event coverage/ }).first().click();

  await expect(page).toHaveURL(/\/services\/event-coverage$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Event coverage");
  await expect(page.getByRole("link", { name: "Book this service" })).toHaveAttribute("href", "/book?service=event-coverage");
  await expect(page.getByRole("link", { name: /Ama and Kojo, a kente wedding/ })).toBeVisible();
  await expect(page.getByText("They found the quiet moments")).toBeVisible();
  await expect(page.getByRole("region", { name: "Other services" }).getByRole("link")).toHaveCount(7);

  await expectNoHorizontalOverflow(page);
  await expectAccessible(page);
  errors.expectClean();
});

test("an unknown service is a 404", async ({ page }) => {
  const response = await page.goto("/services/not-a-service");
  expect(response?.status()).toBe(404);
});

test("about shows the story from the CMS", async ({ page }) => {
  await page.goto("/about");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("About Bezaleel");
  await expect(page.getByText("A production studio in Accra making films")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Named for a craftsman" })).toBeVisible();
  await page.getByRole("link", { name: "Clients and testimonials" }).click();
  await expect(page).toHaveURL(/\/clients$/);
});

test("clients shows the client wall and every testimonial", async ({ page }) => {
  await page.goto("/clients");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Clients and testimonials");
  await expect(page.getByText("Kente House Collective")).toBeVisible();
  await expect(page.getByText("Demo clients")).toBeVisible();
  for (const quote of ["They filmed our product launch", "Three cameras, one stream", "Clear plan, honest quote"]) {
    await expect(page.getByText(quote)).toBeVisible();
  }
  await expectNoHorizontalOverflow(page);
});
