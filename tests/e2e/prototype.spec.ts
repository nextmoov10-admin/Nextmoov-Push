import { test, expect } from "./fixtures";
import { signInWithGuides } from "./mock-session";

test("Profile wizard saves changes and restores them after reload", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Modifier ma carte joueur", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Prénom *", { exact: true }).fill("Sam");
  await dialog.getByLabel("Nom *", { exact: true }).fill("Dupont");
  await dialog.getByRole("button", { name: "Continuer", exact: true }).click();
  await dialog.getByRole("button", { name: "Continuer", exact: true }).click();
  await dialog
    .getByLabel("Présente-toi en quelques mots")
    .fill("Milieu central, disponible pour un nouveau projet sportif.");
  await dialog.getByRole("button", { name: "Enregistrer mon profil" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Sam");
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Sam");
});

test("Opportunity favorite and application debit once", async ({ page }) => {
  await page.goto("/#opportunities");
  await page
    .getByRole("button", { name: "Ajouter FC Horizon aux favoris" })
    .click();
  await page
    .locator(".opportunity-card")
    .first()
    .getByRole("button", { name: "Découvrir", exact: true })
    .click();
  await page.getByRole("button", { name: "Tester la candidature" }).click();
  await expect(
    page.getByRole("button", { name: "Voir ma démarche" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Fermer", exact: true }).click();
  await expect(
    page.getByRole("button", {
      name: "Portefeuille : 16 Moves de démonstration",
    }),
  ).toBeVisible();
  await page
    .locator(".opportunity-card")
    .first()
    .getByRole("button", { name: "Candidature envoyée" })
    .click();
  await expect(
    page.getByRole("button", { name: "Tester la candidature" }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Voir ma démarche" }).click();
  await expect(
    page.locator(".activity-row").filter({ hasText: "FC Horizon" }),
  ).toBeVisible();
  await page.goto("/#favorites");
  await expect(page.locator(".opportunity-card")).toHaveCount(1);
});

test("Contact purchase, tracking and persistent credit balance", async ({
  page,
}) => {
  await page.goto("/#network");
  await page.getByLabel("Région des contacts").selectOption("Bretagne");
  await expect(page.locator(".connection-card")).toHaveCount(1);
  await page.getByRole("button", { name: "Débloquer", exact: true }).click();
  await page.getByRole("button", { name: "Tester le déblocage" }).click();
  await expect(
    page.getByText("Contact fictif débloqué", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Retrouver dans mes démarches" })
    .click();
  await page.getByRole("button", { name: "À contacter", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Contacté", exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Contacté", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", {
      name: "Portefeuille : 17 Moves de démonstration",
    }),
  ).toBeVisible();
});

test("CV downloads as PDF and guide content opens", async ({ page }) => {
  await signInWithGuides(page, [
    "Commence par une présentation courte : ton prénom.",
  ]);
  await page.goto("/#profile");
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Télécharger mon CV" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("CV-NEXT-MOVE-Alex-Martin.pdf");
  expect(await download.failure()).toBeNull();
  await page.goto("/#guides");
  await page.locator(".guide-card").first().click();
  await expect(page.getByRole("dialog")).toContainText(
    "Commence par une présentation courte",
  );
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("A visitor sees the guide title and intro, not the text, and is offered the plans", async ({
  page,
}) => {
  await page.goto("/#guides");
  await page.locator(".guide-card").first().click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Quelques lignes bien choisies");
  await expect(dialog).toContainText("Medium et Premium");
  await expect(
    dialog.getByRole("button", { name: "Marquer ce guide comme terminé" }),
  ).toHaveCount(0);
  await dialog.getByRole("button", { name: "Voir les offres" }).click();
  await expect(page.getByRole("dialog")).toContainText(
    "LES AVANTAGES NEXT MOVE",
  );
});

test("Every view fits narrow, tablet and wide layouts without page overflow", async ({
  page,
}) => {
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const view of [
      "dashboard",
      "opportunities",
      "network",
      "profile",
      "journey",
      "guides",
      "favorites",
    ]) {
      await page.goto("/#" + view);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow, `${view} at ${width}px`).toBeLessThanOrEqual(1);
    }
  }
});

test("No browser errors or broken local assets on main views", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => {
    if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`);
  });
  for (const view of [
    "dashboard",
    "opportunities",
    "network",
    "profile",
    "guides",
  ]) {
    await page.goto("/#" + view);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
  }
  expect(errors).toEqual([]);
});

test("A signed-in player without rights never sees the text or the completion button", async ({
  page,
}) => {
  await signInWithGuides(page, null);
  await page.goto("/#guides");
  for (const i of [0, 1]) {
    await page.locator(".guide-card").nth(i).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("Medium et Premium");
    await expect(dialog.locator(".paragraph-number")).toHaveCount(0);
    await expect(
      dialog.getByRole("button", { name: "Marquer ce guide comme terminé" }),
    ).toHaveCount(0);
    await page.getByRole("button", { name: "Fermer", exact: true }).click();
  }
});

test("A guide that fails to load offers a retry, not the plans", async ({
  page,
}) => {
  await signInWithGuides(page, null);
  await page.route("**/api/guides/*", (route) =>
    route.fulfill({ status: 503, json: { error: "service_unavailable" } }),
  );
  await page.goto("/#guides");
  await page.locator(".guide-card").first().click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("n’a pas pu être chargé");
  await expect(dialog).not.toContainText("Medium et Premium");
  await expect(dialog.getByRole("button", { name: "Réessayer" })).toBeVisible();
});

test("Reopening a guide after a readable one hides the button while loading", async ({
  page,
}) => {
  await signInWithGuides(page, ["Texte."]);
  await page.unroute("**/api/guides/*");
  let release: () => void = () => {};
  const gate = new Promise<void>((r) => (release = r));
  await page.route("**/api/guides/*", async (route) => {
    if (route.request().url().endsWith("/cv")) await gate;
    await route.fulfill({ json: { paragraphs: ["Texte."] } });
  });
  await page.goto("/#guides");
  await page.locator(".guide-card").first().click();
  await expect(
    page.getByRole("button", { name: "Marquer ce guide comme terminé" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Fermer", exact: true }).click();
  await page.locator(".guide-card").nth(1).click();
  await expect(page.getByRole("dialog")).toContainText("Chargement");
  await expect(
    page.getByRole("button", { name: "Marquer ce guide comme terminé" }),
  ).toHaveCount(0);
  release();
});
