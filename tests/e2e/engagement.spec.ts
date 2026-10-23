import { test, expect } from "./fixtures";

test("Moves, level and action rewards stay consistent after reload", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByLabel("Niveau NEXT MOVE 1", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Trouver une opportunité", exact: true })
    .click();
  const offer = page.locator(".opportunity-card").first();
  await expect(offer.locator("time")).toContainText("28 oct. 2026");
  await offer.getByRole("button", { name: "Découvrir", exact: true }).click();
  await page.getByRole("button", { name: "Tester la candidature" }).click();
  await page.getByRole("button", { name: "Fermer", exact: true }).click();
  await page.goto("/#dashboard");
  await page
    .getByRole("button", {
      name: "Récupérer 100 XP : Fais entrer ton profil en jeu",
    })
    .click();
  await expect(
    page.getByLabel("Niveau NEXT MOVE 2", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", {
      name: "Portefeuille : 55 Moves de démonstration",
    }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByLabel("Niveau NEXT MOVE 2", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", {
      name: "Fais entrer ton profil en jeu : XP récupérés",
    }),
  ).toBeDisabled();
  await page
    .getByRole("button", { name: "Choisir un contact", exact: true })
    .click();
  await page
    .locator(".connection-card")
    .first()
    .getByRole("button", { name: "Débloquer", exact: true })
    .click();
  await page.getByRole("button", { name: "Tester le déblocage" }).click();
  await page
    .getByRole("button", { name: "Retrouver dans mes démarches" })
    .click();
  await page.getByRole("button", { name: "À contacter", exact: true }).click();
  await page.goto("/#dashboard");
  await page
    .getByRole("button", {
      name: "Récupérer 150 XP : Lance la première discussion",
    })
    .click();
  await expect(
    page.getByLabel("Niveau NEXT MOVE 3", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", {
      name: "Portefeuille : 35 Moves de démonstration",
    }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Ouvrir mon espace personnel" })
    .click();
  await expect(page.getByRole("dialog")).toContainText("250 XP");
});

test("A deadline expiring while the detail is open blocks the application", async ({
  page,
}) => {
  await page.clock.install({ time: new Date("2026-10-28T22:58:40Z") });
  await page.clock.setSystemTime(new Date("2026-10-28T22:58:40Z"));
  await page.goto("/#opportunities");
  const offer = page.locator(".opportunity-card").first();
  await expect(offer.locator(".opportunity-deadline")).toContainText(
    "Moins d’une minute restante",
  );
  await offer.getByRole("button", { name: "Découvrir", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Tester la candidature" }),
  ).toBeEnabled();
  await page.clock.fastForward(30_000);
  await expect(
    page.getByRole("button", { name: "Candidatures closes", exact: true }),
  ).toBeDisabled();
  await page.getByRole("button", { name: "Fermer", exact: true }).click();
  await expect(
    page.getByRole("button", {
      name: "Portefeuille : 80 Moves de démonstration",
    }),
  ).toBeVisible();
  await page.reload();
  await expect(offer.locator(".opportunity-deadline")).toContainText(
    "Candidatures closes",
  );
});
