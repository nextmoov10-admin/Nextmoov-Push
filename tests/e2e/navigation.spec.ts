import { test, expect } from "@playwright/test";

test("Logo keeps its height and proportions when the desktop menu must scroll", async ({
  page,
}) => {
  for (const height of [600, 768, 900]) {
    await page.setViewportSize({ width: 1366, height });
    await page.goto("/");
    const logo = page.locator(".brand");
    await expect(logo).toBeVisible();
    const box = await logo.boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(85);
    const image = await logo.locator("img").boundingBox();
    expect(image!.width / image!.height).toBeCloseTo(2, 1);
    expect(image!.y).toBeGreaterThanOrEqual(0);
  }
});

test("All five sections and the personal space are reachable directly on mobile", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Navigation mobile" });
  await expect(nav.getByRole("button")).toHaveCount(5);
  for (const [name, view] of [
    ["Carrière", "dashboard"],
    ["Opportunités", "opportunities"],
    ["Réseau", "network"],
    ["Démarches", "journey"],
    ["Vestiaire", "guides"],
  ]) {
    await nav.getByRole("button", { name, exact: true }).click();
    await expect(page).toHaveURL(new RegExp("#" + view + "$"));
    await expect(
      nav.getByRole("button", { name, exact: true }),
    ).toHaveAttribute("aria-current", "page");
  }
  await page
    .getByRole("button", { name: "Ouvrir mon espace personnel" })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Mon profil joueur" })
    .click();
  await expect(page).toHaveURL(/#profile$/);
  await nav.getByRole("button", { name: "Opportunités", exact: true }).click();
  await page
    .getByRole("button", { name: "Mes favoris (0)", exact: true })
    .click();
  await expect(page).toHaveURL(/#favorites$/);
});
