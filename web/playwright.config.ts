import { cpus } from "node:os";
import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end suite. Every spec runs at four screen sizes, because
 * responsiveness is judged on phone, tablet, desktop and large screens.
 *
 * It builds the app once and serves the production build, talking to the
 * mock API with fixed data (mock-api/). Its own ports, and never a server
 * that is already running, so a dev server on another branch can't answer
 * for the suite. E2E_PORT / E2E_API_PORT override the ports.
 */
const PORT = Number(process.env.E2E_PORT ?? 3071);
const API_PORT = Number(process.env.E2E_API_PORT ?? 4071);
const WORKERS = Number(process.env.E2E_WORKERS) || Math.max(1, cpus().length - 1);
/** E2E_CHANNEL=chrome runs on installed Chrome instead of Playwright's own browser. */
const CHANNEL = process.env.E2E_CHANNEL === "chrome" ? "chrome" : undefined;

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 30_000,
  expect: { timeout: 7_000 },
  fullyParallel: true,
  workers: WORKERS,
  retries: 0,
  forbidOnly: !!process.env.CI,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    // Motion off, so rising text and swaying tiles hold still for the
    // accessibility and layout checks.
    reducedMotion: "reduce",
    // Analytics already accepted, so the cookie banner never covers the page; consent.spec.ts starts without it.
    storageState: "tests/e2e/consent-accepted.json",
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "phone",
      use: { ...devices["Desktop Chrome"], channel: CHANNEL, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    },
    {
      name: "tablet",
      use: { ...devices["Desktop Chrome"], channel: CHANNEL, viewport: { width: 820, height: 1180 }, isMobile: true, hasTouch: true },
    },
    { name: "laptop", use: { ...devices["Desktop Chrome"], channel: CHANNEL, viewport: { width: 1440, height: 900 } } },
    { name: "large", use: { ...devices["Desktop Chrome"], channel: CHANNEL, viewport: { width: 2560, height: 1440 } } },
  ],
  webServer: [
    {
      command: "node mock-api/server.mjs",
      url: `http://localhost:${API_PORT}/api/v1/site/`,
      env: { MOCK_API_PORT: String(API_PORT) },
      reuseExistingServer: false,
      timeout: 15_000,
    },
    {
      command: "npm run build && npx react-router-serve ./build/server/index.js",
      url: `http://localhost:${PORT}`,
      env: {
        PORT: String(PORT),
        API_URL: `http://localhost:${API_PORT}/api/v1`,
        SITE_URL: `http://localhost:${PORT}`,
        SESSION_SECRET: "e2e-only-session-secret-0123456789abcdef",
        // Lets the analytics collector (mock-api/areas/tracking.mjs) accept our events.
        FRONTEND_SHARED_SECRET: "e2e-only-frontend-secret",
      },
      reuseExistingServer: false,
      timeout: 180_000,
    },
  ],
});
