import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

/** Pages the suite walks at every screen size. Add each new page here. */
export const PUBLIC_PAGES = [
  "/",
  "/about",
  "/services",
  "/portfolio",
  "/showreel",
  "/clients",
  "/journal",
  "/book",
  "/contact",
  "/privacy",
  "/login",
] as const;

/** Wide enough for the inline navigation (Tailwind lg). */
export function isWide(page: Page): boolean {
  return (page.viewportSize()?.width ?? 0) >= 1024;
}

/**
 * Nothing on the page sticks out past the screen edge. The page clips
 * sideways scroll, so a scroll-width check alone would miss content that is
 * cut off; this checks every element. Elements inside a deliberate scroller
 * (a carousel with overflow auto) are allowed.
 */
export async function expectNoHorizontalOverflow(page: Page) {
  const offenders = await page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const insideScroller = (el: Element) => {
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        const overflowX = getComputedStyle(p).overflowX;
        if (overflowX !== "visible") return true;
      }
      return false;
    };
    const describe = (el: Element) => {
      const id = el.id ? `#${el.id}` : "";
      const cls = typeof el.className === "string" && el.className ? `.${el.className.trim().split(/\s+/).slice(0, 3).join(".")}` : "";
      return `${el.tagName.toLowerCase()}${id}${cls}`;
    };
    const found: string[] = [];
    for (const el of Array.from(document.body.querySelectorAll("*"))) {
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      if (rect.right > width + 1 || rect.left < -1) {
        if (insideScroller(el)) continue;
        found.push(`${describe(el)} (${Math.round(rect.left)} to ${Math.round(rect.right)}, screen ${width})`);
      }
    }
    if (document.documentElement.scrollWidth > width + 1) found.unshift(`page scrolls sideways (${document.documentElement.scrollWidth}px)`);
    return found.slice(0, 10);
  });
  expect(offenders, "content past the screen edge").toEqual([]);
}

/** WCAG 2.1 A and AA: contrast, names, labels, landmarks. */
export async function expectAccessible(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  const summary = results.violations.map(
    (v) => `${v.id}: ${v.help} (${v.nodes.length}) ${v.nodes.slice(0, 2).map((n) => n.target.join(" ")).join(" | ")}`,
  );
  expect(summary, "accessibility violations").toEqual([]);
}

/** Collects uncaught errors and console errors; call expectClean at the end. */
export function trackPageErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });
  return {
    expectClean: () => expect(errors, "errors in the browser").toEqual([]),
  };
}

/** The backend's test-mode password (create_e2e_users; the mock uses it too). */
export const PASSWORD = "Bezaleel-e2e-2026!";

/** Fills in and sends the sign-in form on the current page. */
export async function signIn(page: Page, email: string, password = PASSWORD) {
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

/**
 * Below 1024px the dashboard's links and sign-out sit in the top bar's menu;
 * this opens it there and does nothing on wider screens.
 */
export async function openDashboardMenu(page: Page) {
  if (isWide(page)) return;
  await page.getByRole("button", { name: "Menu" }).click();
  await expect(page.locator("#dash-menu")).toBeVisible();
}
