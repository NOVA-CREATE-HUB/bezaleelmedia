import { expect, test, type Page } from "@playwright/test";

import { expectAccessible, expectNoHorizontalOverflow, trackPageErrors } from "./helpers";

/*
 * The cookie and analytics notice: shown until the visitor chooses, the choice
 * is kept in the bz_consent cookie, "Essential only" stops all collection and
 * "Cookie settings" in the footer opens it again.
 */

const API = `http://localhost:${process.env.E2E_API_PORT ?? 4071}`;

// A first visit: no choice made yet.
test.use({ storageState: { cookies: [], origins: [] } });

async function consentCookie(page: Page) {
  return (await page.context().cookies()).find((c) => c.name === "bz_consent")?.value;
}

test("a first visit asks about analytics, and the choice is remembered", async ({ page }) => {
  const errors = trackPageErrors(page);
  await page.goto("/");
  const banner = page.getByRole("region", { name: "Help us make the site better?" });
  await expect(banner).toBeVisible();
  await expectNoHorizontalOverflow(page);
  await expectAccessible(page);

  await banner.getByText("What we collect").click();
  await expect(banner.getByText(/never tracked/)).toBeVisible();

  // The full notice is one click away, and the banner waits there for the choice.
  await banner.getByRole("link", { name: "Read our privacy notice" }).click();
  await expect(page).toHaveURL(/\/privacy$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Privacy");
  await expect(page.getByRole("heading", { name: "Cookies", level: 2 })).toBeVisible();

  await banner.getByRole("button", { name: "Accept analytics" }).click();
  await expect(banner).toBeHidden();
  expect(await consentCookie(page)).toBe("all");

  await page.goto("/about");
  await expect(page.getByRole("region", { name: "Help us make the site better?" })).toBeHidden();
  errors.expectClean();
});

test("essential only records nothing, and the footer reopens the choice", async ({ browser }, info) => {
  const marker = `e2e-consent-${info.project.name}-${Date.now().toString(36)}`;
  const { viewport, isMobile, hasTouch, baseURL } = info.project.use;
  const context = await browser.newContext({
    viewport,
    isMobile,
    hasTouch,
    baseURL,
    reducedMotion: "reduce",
    userAgent: `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36 ${marker}`,
  });
  const page = await context.newPage();
  await page.goto("/");
  await page.getByRole("button", { name: "Essential only" }).click();
  expect(await consentCookie(page)).toBe("essential");

  // Pages after the choice are not counted, by our server or the browser.
  await page.goto("/portfolio");
  await page.goto("/about");
  await page.close({ runBeforeUnload: true });
  await new Promise((r) => setTimeout(r, 1500));
  const res = await fetch(`${API}/__test/analytics/?ua=${encodeURIComponent(marker)}`);
  const events = ((await res.json()) as Array<{ events: Array<{ path?: string }> }>).flatMap((b) => b.events);
  expect(events.filter((e) => e.path === "/portfolio" || e.path === "/about")).toEqual([]);

  const again = await context.newPage();
  await again.goto("/about");
  await expect(again.getByRole("region", { name: "Help us make the site better?" })).toBeHidden();
  await again.getByRole("contentinfo").getByRole("button", { name: "Cookie settings" }).click();
  const banner = again.getByRole("region", { name: "Help us make the site better?" });
  await expect(banner).toBeVisible();
  await expect(banner.getByRole("status")).toHaveText("Your current choice: essential only.");
  await banner.getByRole("button", { name: "Accept analytics" }).click();
  expect(await consentCookie(again)).toBe("all");
  await context.close();
});

test("the privacy page opens the cookie choice", async ({ page }) => {
  await page.goto("/privacy");
  await page.getByRole("button", { name: "Essential only" }).click();
  await page.getByRole("region", { name: "Change what we record about your visits." }).getByRole("button", { name: "Cookie settings" }).click();
  const banner = page.getByRole("region", { name: "Help us make the site better?" });
  await expect(banner).toBeVisible();
  await expect(banner.getByRole("status")).toHaveText("Your current choice: essential only.");
});
