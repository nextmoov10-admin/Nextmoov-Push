import { test as base, expect } from "@playwright/test";

// Fixed catalogue dates must not make the tests depend on the day they run.
export const test = base.extend({
  page: async ({ page }, use) => {
    await page.clock.setFixedTime(new Date("2026-10-23T12:00:00.000Z"));
    await use(page);
  },
});
export { expect };
