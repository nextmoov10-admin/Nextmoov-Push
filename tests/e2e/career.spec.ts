import { test, expect } from "@playwright/test";

test("Preparation missions unlock a card style once and survive reload without spending credits", async ({
  page,
}) => {
  await page.goto("/");
  await page.locator(".mission-details summary").click();
  await expect(
    page.getByRole("button", { name: "Glace, déblocage à 200 XP" }),
  ).toBeDisabled();
  await page
    .getByRole("button", { name: "Ajouter FC Horizon aux favoris" })
    .click();
  await page
    .getByRole("button", { name: "Récupérer 50 XP : Repère ton prochain défi" })
    .click();
  await expect(page.getByTestId("career-xp")).toContainText("50");
  await page
    .getByRole("button", { name: "Lire le guide : Entre dans le vestiaire" })
    .click();
  await page
    .getByRole("button", { name: "Marquer ce guide comme terminé" })
    .click();
  await page.getByRole("button", { name: "Fermer", exact: true }).click();
  await page
    .getByRole("button", { name: "Récupérer 75 XP : Entre dans le vestiaire" })
    .click();
  await expect(page.getByTestId("career-xp")).toContainText("125");
  const download = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Créer mon CV : Prépare ta carte de visite" })
    .click();
  expect(await (await download).failure()).toBeNull();
  await page
    .getByRole("button", {
      name: "Récupérer 75 XP : Prépare ta carte de visite",
    })
    .click();
  await expect(page.getByTestId("career-xp")).toContainText("200");
  await page.getByRole("button", { name: "Style Glace", exact: true }).click();
  await page.reload();
  await page.locator(".mission-details summary").click();
  await expect(
    page.getByRole("button", { name: "Style Glace", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("career-xp")).toContainText("200");
  await expect(
    page.getByRole("button", {
      name: "Prépare ta carte de visite : XP récupérés",
    }),
  ).toBeDisabled();
  await expect(
    page.getByRole("button", {
      name: "Portefeuille : 80 crédits de démonstration",
    }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Mon poste", exact: true }).click();
  await expect(page.getByLabel("Poste déclaré : Milieu central")).toBeVisible();
});
