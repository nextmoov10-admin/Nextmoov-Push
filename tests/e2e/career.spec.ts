import { test, expect, mockBilling, subscriber, openProfile } from "./fixtures";

test("Home has no missions and completed guides automatically unlock a style", async ({
  page,
  isMobile,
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
  // The card and its styles live on the profile.
  await page.goto("/app/#profile");
  await expect(
    page.getByRole("button", { name: "Glace, déblocage à 200 XP" }),
  ).toBeDisabled();
  await page.goto("/app/#opportunities");
  await page
    .getByRole("button", { name: "Ajouter FC Horizon aux favoris" })
    .click();
  await expect(
    page.getByLabel("Niveau NextMoov 1", { exact: true }),
  ).toHaveCount(1);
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
    .locator(".connection-card", { hasText: "Entraîneur" })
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
  await page.goto("/app/#profile");
  await page.getByRole("button", { name: "Style Glace", exact: true }).click();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Style Glace", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByLabel("Niveau NextMoov 3", { exact: true }),
  ).toHaveCount(1);
  // On a phone the full card, with its pitch view, is on the profile page.
  if (isMobile) await page.goto("/app/#profile");
  await page.getByRole("button", { name: "Mon poste", exact: true }).click();
  await expect(page.getByLabel("Poste déclaré : Milieu central")).toBeVisible();
  await page.goto("/app/#guides");
  await page.locator(".guide-card").first().click();
  await expect(
    page.getByRole("button", { name: "Guide terminé", exact: true }),
  ).toBeDisabled();
  await page.getByRole("button", { name: "Fermer", exact: true }).click();
  await openProfile(page);
  await expect(page.locator(".account-progression")).toContainText("200 XP");
});

test("The card becomes a picture to share, for every player", async ({ page }) => {
  await page.goto("/app/#profile");
  const save = page.getByRole("button", { name: "Télécharger ma carte en image" });
  await expect(save).toBeEnabled();
  const download = page.waitForEvent("download");
  await save.click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^carte-.+\.png$/);
  await file.saveAs(test.info().outputPath("carte.png"));
  await expect(page.getByText("Ta carte est prête à être partagée.")).toBeVisible();
});
