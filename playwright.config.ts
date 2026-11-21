import { defineConfig, devices } from "@playwright/test";
import { existsSync } from "node:fs";
const installedChrome =
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const production = process.env.PLAYWRIGHT_TEST_PRODUCTION === "1";
const port = process.env.PLAYWRIGHT_PORT || "3000";
const baseURL = `http://localhost:${port}`;
export default defineConfig({
  testDir: "./tests",
  timeout: 30_000,
  fullyParallel: false,
  workers: 1,
  use: {
    baseURL,
    trace: "retain-on-failure",
    launchOptions: {
      executablePath:
        process.env.PLAYWRIGHT_CHROME_PATH ||
        (existsSync(installedChrome) ? installedChrome : undefined),
    },
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    {
      name: "mobile",
      use: { ...devices["iPhone 13"], defaultBrowserType: "chromium" },
    },
  ],
  webServer: {
    command: production
      ? "npm run start"
      : `npm run dev -- --hostname localhost --port ${port}`,
    env: { HOSTNAME: "localhost", PORT: port },
    url: `${baseURL}/login`,
    reuseExistingServer: !production && !process.env.CI,
  },
});
