/** Read-only browser smoke after login. Credentials are supplied only at runtime. */
import { chromium } from "@playwright/test";
import { existsSync } from "node:fs";
const phone = process.env.EVENTO_STAGING_PHONE;
const password = process.env.EVENTO_STAGING_PASSWORD;
if (!phone || !password)
  throw new Error(
    "Set EVENTO_STAGING_PHONE and EVENTO_STAGING_PASSWORD in your shell.",
  );
const localChrome =
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const browser = await chromium.launch({
  executablePath:
    process.env.PLAYWRIGHT_CHROME_PATH ||
    (existsSync(localChrome) ? localChrome : undefined),
});
const context = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
});
const page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
try {
  await page.goto("http://localhost:3000/login");
  await page.getByLabel("Phone number").fill(phone);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await page.waitForURL(/\/(dashboard|today|pending|change-password)$/);
  const session = await page.evaluate(async () => {
    const response = await fetch(
      "https://evento-backend-stage.evento-backend.workers.dev/api/v1/auth/session",
      { credentials: "include" },
    );
    if (!response.ok) throw new Error("Session restoration failed");
    return (await response.json()).data;
  });
  if (session.user.status !== "active" || session.user.mustChangePassword)
    throw new Error(
      "Use an active test account that has completed password setup.",
    );
  const paths =
    session.user.role === "worker"
      ? [
          "/today",
          "/schedule",
          "/me",
          ...(session.user.workerType === "permanent" ? ["/expenses"] : []),
        ]
      : [
          "/dashboard",
          "/calendar",
          "/stock",
          "/rentals",
          "/staff",
          "/accounts",
          "/attendance",
          "/galleries",
          "/more",
          "/infrastructure",
          "/accounts/events",
          "/accounts/rentals",
          "/accounts/salaries",
          "/accounts/temp-payments",
          "/accounts/temp-expenses",
          ...(session.user.role === "owner" ? ["/reports", "/settings"] : []),
        ];
  for (const path of paths) {
    await page.goto("http://localhost:3000" + path);
    await page.waitForLoadState("networkidle");
    if (await page.locator("main [role=alert]").count())
      throw new Error(`Screen error on ${path}`);
    console.log(`PASS ${path}`);
  }
  if (errors.length) throw new Error(errors.join("\n"));
  // Revoke this smoke-test session; operational records were only read.
  await page.evaluate(async () => {
    await fetch(
      "https://evento-backend-stage.evento-backend.workers.dev/api/v1/auth/logout",
      { method: "POST", credentials: "include" },
    );
  });
  console.log("PASS browser session, role screens, and logout");
} finally {
  // Also revoke the verification session if a screen check fails.
  await page.evaluate(async () => {
    await fetch("https://evento-backend-stage.evento-backend.workers.dev/api/v1/auth/logout", {method:"POST",credentials:"include"});
  }).catch(() => {});
  await browser.close();
}
