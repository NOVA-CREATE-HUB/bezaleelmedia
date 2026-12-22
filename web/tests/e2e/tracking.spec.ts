import { expect, test, type Browser, type TestInfo } from "@playwright/test";

import { signIn } from "./helpers";

/*
 * Analytics collection: the server records page views, the browser tracker
 * sends clicks and form steps through /events, form values never leave the
 * browser, and staff are never counted. The mock collector
 * (mock-api/areas/tracking.mjs) keeps what it received; each test browses
 * with its own user agent so it only reads its own events.
 */

const API = `http://localhost:${process.env.E2E_API_PORT ?? 4071}`;

type Batch = { ua: string; events: Array<{ type: string; path?: string; utm_source?: string; value?: Record<string, unknown> }> };

async function visitor(browser: Browser, info: TestInfo) {
  const marker = `e2e-track-${info.project.name}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  const { viewport, isMobile, hasTouch, baseURL } = info.project.use;
  const context = await browser.newContext({
    viewport,
    isMobile,
    hasTouch,
    baseURL,
    reducedMotion: "reduce",
    userAgent: `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36 ${marker}`,
  });
  // The visitor accepted analytics on the cookie banner.
  await context.addCookies([{ name: "bz_consent", value: "all", url: baseURL ?? "http://localhost" }]);
  const page = await context.newPage();
  const events = async () => {
    const res = await fetch(`${API}/__test/analytics/?ua=${encodeURIComponent(marker)}`);
    return ((await res.json()) as Batch[]).flatMap((b) => b.events);
  };
  const raw = async () => (await fetch(`${API}/__test/analytics/?ua=${encodeURIComponent(marker)}`)).text();
  return { context, page, events, raw };
}

test("the server records a page view with where the visit came from", async ({ browser }, info) => {
  const { context, page, events } = await visitor(browser, info);
  await page.goto("/about?utm_source=e2e-newsletter&utm_medium=email");
  await expect
    .poll(async () => (await events()).find((e) => e.type === "page_view" && e.path === "/about"))
    .toMatchObject({ utm_source: "e2e-newsletter" });
  await context.close();
});

test("a button click is sent when the visitor moves on", async ({ browser }, info) => {
  const { context, page, events } = await visitor(browser, info);
  await page.goto("/");
  const cta = page.locator('[data-track="cta"][data-track-location="hero"]').first();
  await expect(cta).toBeVisible();
  await cta.click();
  await page.waitForURL(/\/(book|portfolio)/);
  await expect
    .poll(async () => (await events()).find((e) => e.type === "cta_click"))
    .toMatchObject({ path: "/", value: { location: "hero" } });
  // The move itself is a page view sent from the browser.
  await expect.poll(async () => (await events()).filter((e) => e.type === "page_view").length).toBeGreaterThanOrEqual(2);
  await context.close();
});

test("form steps are counted by field name and never carry what was typed", async ({ browser }, info) => {
  const { context, page, events, raw } = await visitor(browser, info);
  await page.goto("/book");
  await expect(page.getByRole("button", { name: "Send my brief" })).toBeVisible();
  await page.getByLabel("Your name").fill("Secret Visitor Name");
  await page.getByLabel("Email address").fill("secret.visitor@example.com");
  await page.getByLabel(/Phone or WhatsApp/).fill("0241112222");
  await page.getByLabel("About the project").fill("Confidential plans for a private wedding in Kumasi.");
  await page.getByLabel("Your name").focus();
  // Leaving the half-filled form.
  await page.close({ runBeforeUnload: true });

  await expect
    .poll(async () => (await events()).map((e) => e.type))
    .toEqual(expect.arrayContaining(["form_view", "form_start", "field_completed", "form_abandon"]));
  const fields = (await events()).filter((e) => e.type === "field_completed").map((e) => e.value?.field);
  expect(fields).toEqual(expect.arrayContaining(["name", "email", "phone", "description"]));
  const sent = await raw();
  for (const typed of ["Secret Visitor Name", "secret.visitor", "0241112222", "Confidential", "Kumasi"]) {
    expect(sent, `"${typed}" must never be sent`).not.toContain(typed);
  }
  await context.close();
});

test("signed-in staff and the dashboard send nothing", async ({ browser }, info) => {
  const { context, page, events } = await visitor(browser, info);
  await page.goto("/login");
  await signIn(page, "editor@e2e.test");
  await page.waitForURL(/\/dashboard/);
  await page.goto("/");
  await page.locator('[data-track="cta"]').first().click();
  await page.goto("/portfolio");
  await page.goto("/dashboard/editor");
  await page.close({ runBeforeUnload: true });
  // Give a stray beacon or page view time to arrive.
  await new Promise((r) => setTimeout(r, 1500));
  expect(await events()).toEqual([]);
  await context.close();
});
