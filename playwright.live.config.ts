// Real Stripe test-mode journey against the deployed preview. Run: npm run test:live
import { readFileSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";

// Line 2: user, line 3: password. Never logged; traces stay off because they record headers.
const access = readFileSync("/root/NextMove/preview-acces.txt", "utf8").split("\n");

export default defineConfig({
  testDir: "./tests/e2e",
  testMatch: "stripe-live.spec.ts",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 8 * 60_000,
  outputDir: "test-results/live",
  use: {
    baseURL: "https://nextmove.82-29-170-102.sslip.io",
    headless: true,
    actionTimeout: 30_000,
    trace: "off",
    video: "off",
    screenshot: "off",
    locale: "fr-FR",
    httpCredentials: { username: access[1].trim(), password: access[2].trim() },
    launchOptions: {
      executablePath: "/usr/bin/chromium",
      args: ["--no-sandbox"],
    },
  },
  projects: [
    {
      name: "desktop",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1440, height: 1000 },
      },
    },
    {
      name: "mobile",
      use: { ...devices["Pixel 7"], viewport: { width: 390, height: 844 } },
    },
  ],
  reporter: "list",
});
