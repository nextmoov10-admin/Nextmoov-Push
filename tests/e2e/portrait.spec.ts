import { test, expect } from "./fixtures";

const pixel = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aJ1kAAAAASUVORK5CYII=",
  "base64",
);

test("A player can save, reload and remove a local portrait", async ({
  page,
}) => {
  // The full player card lives on the profile page.
  await page.goto("/app/#profile");
  await expect(
    page
      .locator(".player-default-portrait .player-initials")
      .filter({ visible: true }),
  ).toBeVisible();
  await expect(page.locator(".avatar-button .player-initials")).toBeVisible();
  await page
    .getByRole("button", { name: "Ajouter ma photo", exact: true })
    .filter({ visible: true })
    .click();
  const input = page.getByLabel("Photo de profil", { exact: true });
  await input.setInputFiles({
    name: "portrait.png",
    mimeType: "image/png",
    buffer: pixel,
  });
  await expect(page.getByAltText("Aperçu de ta photo")).toBeVisible();
  // An invalid replacement must leave the selected portrait intact.
  await input.setInputFiles({
    name: "portrait.svg",
    mimeType: "image/svg+xml",
    buffer: Buffer.from("<svg></svg>"),
  });
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText(
    "JPG, PNG ou WebP",
  );
  await expect(page.getByAltText("Aperçu de ta photo")).toBeVisible();
  await page.getByRole("button", { name: "Continuer", exact: true }).click();
  await page.getByRole("button", { name: "Continuer", exact: true }).click();
  await page
    .getByRole("button", { name: "Enregistrer mon profil", exact: true })
    .click();
  await page.reload();
  await expect(
    page.getByAltText("Portrait de Alex Martin").filter({ visible: true }),
  ).toBeVisible();
  await expect(page.locator(".player-default-portrait")).toHaveCount(0);
  await expect(page.locator(".avatar-button > img")).toBeVisible();
  await expect(page.locator(".avatar-button .player-initials")).toHaveCount(0);
  await page
    .getByRole("button", { name: "Changer ma photo", exact: true })
    .filter({ visible: true })
    .click();
  await page
    .getByRole("button", { name: "Retirer ma photo", exact: true })
    .click();
  await expect(page.getByAltText("Aperçu de ta photo")).toHaveCount(0);
  await expect(
    page.locator(".photo-picker-preview .player-initials"),
  ).toBeVisible();
  await page.getByRole("button", { name: "Continuer", exact: true }).click();
  await page.getByRole("button", { name: "Continuer", exact: true }).click();
  await page
    .getByRole("button", { name: "Enregistrer mon profil", exact: true })
    .click();
  await page.reload();
  await expect(page.getByAltText("Portrait de Alex Martin")).toHaveCount(0);
  await expect(
    page
      .locator(".player-default-portrait .player-initials")
      .filter({ visible: true }),
  ).toBeVisible();
  await expect(page.locator(".avatar-button .player-initials")).toBeVisible();
  await expect(
    page
      .getByRole("button", { name: "Ajouter ma photo", exact: true })
      .filter({ visible: true }),
  ).toBeVisible();
});
