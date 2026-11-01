import { test, expect } from "./fixtures";

test("Purchases award XP automatically once and survive reload", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByLabel("Niveau NEXT MOVE 1", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Explorer les opportunités", exact: true })
    .click();
  const offer = page.locator(".opportunity-card").first();
  await offer.getByRole("button", { name: "Découvrir", exact: true }).click();
  await page.getByRole("button", { name: "Fermer", exact: true }).click();
  await expect(
    page.getByLabel("Niveau NEXT MOVE 1", { exact: true }),
  ).toBeVisible();
  await offer.getByRole("button", { name: "Découvrir", exact: true }).click();
  await page.getByRole("button", { name: "Tester la candidature" }).click();
  await page.getByRole("button", { name: "Fermer", exact: true }).click();
  await expect(
    page.getByLabel("Niveau NEXT MOVE 2", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", {
      name: "Portefeuille : 16 Moves de démonstration",
    }),
  ).toBeVisible();
  await page.reload();
  await offer.getByRole("button", { name: "Candidature envoyée" }).click();
  await expect(
    page.getByRole("button", { name: "Tester la candidature" }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Fermer", exact: true }).click();
  await page.goto("/#network");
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
  await page.reload();
  await expect(
    page.getByRole("button", {
      name: "Portefeuille : 12 Moves de démonstration",
    }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Ouvrir mon espace personnel" })
    .click();
  await expect(page.locator(".account-progression")).toContainText("150 XP");
  await expect(page.getByRole("dialog")).not.toContainText("missions");
});

test("A deadline expiring while the detail is open blocks the application", async ({
  page,
}) => {
  await page.clock.install({ time: new Date("2027-03-14T22:58:40Z") });
  await page.clock.setSystemTime(new Date("2027-03-14T22:58:40Z"));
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
      name: "Portefeuille : 20 Moves de démonstration",
    }),
  ).toBeVisible();
  await page.reload();
  await expect(offer).not.toContainText("FC Horizon");
});

test("Closed offers leave discovery but stay in favorites", async ({
  page,
}) => {
  await page.goto("/#opportunities");
  await page
    .getByRole("button", { name: "Ajouter FC Horizon aux favoris" })
    .click();
  await expect(page.locator(".opportunity-card")).toContainText(
    "3 joueurs retenus",
  );
  await expect(
    page.getByRole("button", { name: "Retirer FC Horizon des favoris" }),
  ).toBeVisible();
  await page.waitForFunction(() =>
    Object.keys(localStorage).some((k) =>
      (localStorage.getItem(k) ?? "").includes('"favorites":["opp-1"'),
    ),
  );
  await page.clock.setFixedTime(new Date("2027-03-15T12:00:00Z"));
  await page.goto("/#opportunities");
  await page.reload();
  await expect(
    page.locator(".opportunity-card", { hasText: "FC Horizon" }),
  ).toHaveCount(0);
  await page.goto("/#dashboard");
  await expect(page.locator(".dashboard-opportunities")).not.toContainText(
    "FC Horizon",
  );
  await page.goto("/#favorites");
  await expect(page.locator(".opportunity-card")).toContainText(
    "Candidatures closes",
  );
});
