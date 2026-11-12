import { test, expect, mockBilling, subscriber } from "./fixtures";

test("Home has no missions and completed guides automatically unlock a style", async ({
  page,
}) => {
  await mockBilling(page, subscriber("medium", { balance: 20 }));
  await page.route("**/api/guides/*", (route) =>
    route.fulfill({ json: { paragraphs: ["Texte du guide."] } }),
  );
  await page.goto("/app/");
  await expect(page.locator(".career-hub, .action-missions")).toHaveCount(0);
  await expect(
    page.getByText(/MODE CARRIÈRE|CHAPITRE|Récupérer.*XP/),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Glace, déblocage à 200 XP" }),
  ).toBeDisabled();
  await page.goto("/app/#opportunities");
  await page
    .getByRole("button", { name: "Ajouter FC Horizon aux favoris" })
    .click();
  await expect(
    page.getByLabel("Niveau NEXT MOVE 1", { exact: true }),
  ).toBeVisible();
  for (let i = 0; i < 3; i++) {
    await page.goto("/app/#guides");
    await page.locator(".guide-card").nth(i).click();
    await page
      .getByRole("button", { name: "Marquer ce guide comme terminé" })
      .click();
    await expect(
      page.getByRole("button", { name: "Guide terminé", exact: true }),
    ).toBeDisabled();
    await page.getByRole("button", { name: "Fermer", exact: true }).click();
  }
  await page.goto("/app/#network/fc-horizon");
  await page
    .locator(".connection-card")
    .first()
    .getByRole("button", { name: "Débloquer", exact: true })
    .click();
  await page
    .locator(".contact-detail")
    .getByRole("button", { name: "Débloquer" })
    .click();
  await page
    .locator(".spend-confirm")
    .getByRole("button", { name: "Débloquer" })
    .click();
  await expect(page.locator(".contact-unlocked")).toBeVisible();
  await page.getByRole("button", { name: "Fermer", exact: true }).click();
  await page.goto("/app/#dashboard");
  await page.getByRole("button", { name: "Style Glace", exact: true }).click();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Style Glace", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByLabel("Niveau NEXT MOVE 3", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Mon poste", exact: true }).click();
  await expect(page.getByLabel("Poste déclaré : Milieu central")).toBeVisible();
  await page.goto("/app/#guides");
  await page.locator(".guide-card").first().click();
  await expect(
    page.getByRole("button", { name: "Guide terminé", exact: true }),
  ).toBeDisabled();
  await page.getByRole("button", { name: "Fermer", exact: true }).click();
  await page
    .getByRole("button", { name: "Ouvrir mon espace personnel" })
    .click();
  await expect(page.locator(".account-progression")).toContainText("200 XP");
});
