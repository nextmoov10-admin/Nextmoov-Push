import { test, expect } from "./fixtures";
import AxeBuilder from "@axe-core/playwright";

test("Main views and profile wizard pass automated accessibility checks", async ({
  page,
}) => {
  test.setTimeout(90000);
  for (const view of [
    "dashboard",
    "opportunities",
    "network",
    "profile",
    "journey",
    "guides",
    "favorites",
  ]) {
    await page.goto("/app/#" + view);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const scan = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    expect(
      scan.violations.map((v) => ({
        id: v.id,
        nodes: v.nodes.map((n) => ({
          target: n.target,
          summary: n.failureSummary,
        })),
      })),
      view,
    ).toEqual([]);
  }
  await page.goto("/app/");
  await page
    .getByRole("button", { name: "Modifier ma carte joueur", exact: true })
    .click();
  const scan = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(
    scan.violations.map((v) => ({
      id: v.id,
      nodes: v.nodes.map((n) => ({
        target: n.target,
        summary: n.failureSummary,
      })),
    })),
    "profile wizard",
  ).toEqual([]);
});
