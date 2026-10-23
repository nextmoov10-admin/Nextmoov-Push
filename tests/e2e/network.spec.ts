import { test, expect } from "./fixtures";
import AxeBuilder from "@axe-core/playwright";
import { initialState } from "../../src/lib/demo";

test("Network criteria intersect, empty results recover, acquired cards stay out of the selection", async ({
  page,
}) => {
  await page.goto("/#network");
  await page
    .getByLabel("Région des contacts")
    .selectOption("Auvergne-Rhône-Alpes");
  await page.getByLabel("Catégorie", { exact: true }).selectOption("U19");
  await page.getByLabel("Niveau visé").selectOption("National U19");
  await expect(page.locator(".connection-card")).toHaveCount(1);
  await expect(page.locator(".connection-card")).toContainText(
    "Responsable du recrutement",
  );
  await page
    .getByRole("button", { name: "Accès Classique", exact: true })
    .click();
  await expect(page.locator(".connection-card")).toContainText(
    "Préparateur physique",
  );
  await page.getByRole("button", { name: "Coaching", exact: true }).click();
  await expect(page.locator(".network-empty")).toBeVisible();
  await page.getByRole("button", { name: "Réinitialiser les filtres" }).click();
  await expect(page.locator(".connection-card")).toHaveCount(4);
  await page
    .locator(".connection-card")
    .first()
    .getByRole("button", { name: "Débloquer", exact: true })
    .click();
  await page.getByRole("button", { name: "Fermer", exact: true }).click();
  await expect(
    page.getByRole("button", {
      name: "Portefeuille : 80 Moves de démonstration",
    }),
  ).toBeVisible();
  await page
    .locator(".connection-card")
    .first()
    .getByRole("button", { name: "Débloquer", exact: true })
    .click();
  await page.getByRole("button", { name: "Tester le déblocage" }).click();
  await expect(
    page.getByText("Contact fictif débloqué", { exact: true }),
  ).toBeVisible();
  const scan = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(
    scan.violations.map((v) => ({
      id: v.id,
      nodes: v.nodes.map((n) => n.failureSummary),
    })),
  ).toEqual([]);
  await page.getByRole("button", { name: "Fermer", exact: true }).click();
  await expect(page.locator(".connection-card")).toHaveCount(3);
  await page.reload();
  await expect(page.locator(".connection-card")).toHaveCount(3);
  await page
    .getByRole("button", { name: "Mes contacts 1", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Voir Entraîneur principal", exact: true })
    .click();
  await expect(
    page.getByText("Contact fictif débloqué", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Tester le déblocage" }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Fermer", exact: true }).click();
  await expect(
    page.getByRole("button", {
      name: "Portefeuille : 60 Moves de démonstration",
    }),
  ).toBeVisible();
});

test("Freemium works at zero Moves and Premium remains blocked", async ({
  page,
}) => {
  await page.addInitScript(
    (state) =>
      localStorage.setItem("nextmove.prototype.v1", JSON.stringify(state)),
    { ...initialState, credits: 0 },
  );
  await page.goto("/#network");
  await page
    .locator(".connection-card")
    .first()
    .getByRole("button", { name: "Débloquer", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Tester le déblocage" }),
  ).toBeDisabled();
  await expect(page.getByRole("dialog")).toContainText("Il te manque 20 Moves");
  await page.getByRole("button", { name: "Fermer", exact: true }).click();
  await page
    .getByRole("button", { name: "Accès Freemium", exact: true })
    .click();
  await page.getByLabel("Région des contacts").selectOption("Île-de-France");
  await expect(page.locator(".connection-card")).toHaveCount(1);
  await expect(page.locator(".connection-card")).toContainText("Gratuit");
  await page
    .locator(".connection-card")
    .getByRole("button", { name: "Débloquer", exact: true })
    .click();
  const scan = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(
    scan.violations.map((v) => ({
      id: v.id,
      nodes: v.nodes.map((n) => n.failureSummary),
    })),
  ).toEqual([]);
  await page.getByRole("button", { name: "Tester le déblocage" }).click();
  await expect(
    page.getByText("Contact fictif débloqué", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Retrouver dans mes démarches" })
    .click();
  await expect(
    page.getByRole("button", {
      name: "Portefeuille : 0 Moves de démonstration",
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "À contacter", exact: true }),
  ).toBeVisible();
});
