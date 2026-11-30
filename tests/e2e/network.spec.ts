import { test, expect } from "./fixtures";
import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { initialState } from "../../src/lib/demo";

const scanPage = async (page: Page) => {
  const scan = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(
    scan.violations.map((v) => ({
      id: v.id,
      nodes: v.nodes.map((n) => n.failureSummary),
    })),
  ).toEqual([]);
};

test("The country filter narrows clubs and regions", async ({ page }) => {
  await page.goto("/app/#network");
  const country = page
    .locator(".network-field", { hasText: /^Pays/ })
    .locator("select");
  await expect(country).toHaveValue("Tous les pays");
  await country.selectOption("France");
  await expect(page.locator(".club-card")).toHaveCount(7);
  await expect(page.getByLabel("Région du club")).toContainText("Bretagne");
});

test("Filters lead to a club, the club lists its staff, a contact is bought", async ({
  page,
}) => {
  await page.goto("/app/#network");
  await expect(page.locator(".club-card")).toHaveCount(7);
  await page.getByLabel("Région du club").selectOption("Auvergne-Rhône-Alpes");
  await page.getByRole("button", { name: "Filtres", exact: true }).click();
  await page
    .getByRole("combobox", { name: "Gamme", exact: true })
    .selectOption("premium");
  await page
    .getByRole("combobox", { name: "Catégorie", exact: true })
    .selectOption("U19");
  await page.getByLabel("Niveau visé").selectOption("National U19");
  await expect(page.locator(".club-card")).toHaveCount(1);
  await expect(page.locator(".club-card")).toContainText("Sporting des Alpes");
  await page
    .getByRole("searchbox", { name: "Quel club cherches-tu ?" })
    .fill("coach");
  await expect(page.locator(".network-empty")).toBeVisible();
  await page.getByRole("button", { name: "Réinitialiser les filtres" }).click();
  await expect(page.locator(".club-card")).toHaveCount(7);

  await page
    .locator(".club-card", { hasText: "FC Horizon" })
    .getByRole("button", { name: "Voir le club" })
    .click();
  await expect(page.locator(".club-header")).toContainText("FC Horizon");
  await expect(page.locator(".connection-card")).toHaveCount(4);
  await scanPage(page);
  const first = page.locator(".connection-card", { hasText: "Entraîneur principal" });
  await first.getByRole("button", { name: "Débloquer", exact: true }).click();
  await page.getByRole("button", { name: "Fermer", exact: true }).click();
  await expect(
    page.getByRole("button", {
      name: "Portefeuille : 20 Moves de démonstration",
    }),
  ).toBeVisible();
  await first.getByRole("button", { name: "Débloquer", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("FC Horizon");
  await page.getByRole("button", { name: "Tester le déblocage" }).click();
  await expect(
    page.getByText("Déblocage de démonstration", { exact: true }),
  ).toBeVisible();
  await scanPage(page);
  await page.getByRole("button", { name: "Fermer", exact: true }).click();
  await expect(page.locator(".connection-card")).toHaveCount(4);
  await expect(first).toContainText("Débloqué");
  await page.reload();
  await expect(first).toContainText("Débloqué");
  await first.getByRole("button", { name: "Voir le contact" }).click();
  await expect(
    page.getByRole("button", { name: "Tester le déblocage" }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Fermer", exact: true }).click();
  await expect(
    page.getByRole("button", {
      name: "Portefeuille : 16 Moves de démonstration",
    }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Tous les clubs" }).click();
  await expect(page.locator(".club-card").first()).toContainText("1 débloqué");
  await page
    .getByRole("button", { name: "Mes contacts 1", exact: true })
    .click();
  await expect(page.locator(".activity-row")).toContainText("FC Horizon");
});

test("Back returns from a club to the list with its filters, a wrong club opens the list", async ({
  page,
}) => {
  await page.goto("/app/#network");
  await page.getByLabel("Région du club").selectOption("Bretagne");
  await page.getByRole("button", { name: "Voir le club" }).click();
  await expect(page.locator(".club-header")).toContainText("Stade d’Armor");
  await page.goBack();
  await expect(page.locator(".club-card")).toHaveCount(1);
  await expect(page.getByLabel("Région du club")).toHaveValue("Bretagne");
  await page.goto("/app/#network/inconnu");
  await expect(page.locator(".network-search")).toBeVisible();
});

test("Freemium works at zero Moves and Premium remains blocked", async ({
  page,
}) => {
  await page.addInitScript(
    (state) =>
      localStorage.setItem("nextmove.prototype.v1", JSON.stringify(state)),
    { ...initialState, credits: 0 },
  );
  await page.goto("/app/#network/fc-horizon");
  await page
    .locator(".connection-card", { hasText: "Entraîneur principal" })
    .getByRole("button", { name: "Débloquer", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Tester le déblocage" }),
  ).toBeDisabled();
  await expect(page.getByRole("dialog")).toContainText("Il te manque 4 Moves");
  await page.getByRole("button", { name: "Fermer", exact: true }).click();
  const free = page.locator(".connection-card", { hasText: "Secrétariat" });
  await expect(free).toContainText("Gratuit");
  await free.getByRole("button", { name: "Débloquer", exact: true }).click();
  await scanPage(page);
  await page.getByRole("button", { name: "Tester le déblocage" }).click();
  await expect(
    page.getByText("Déblocage de démonstration", { exact: true }),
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

test("Club search is immediate, understands unaccented terms and keeps filters visible", async ({
  page,
}) => {
  await page.goto("/app/#network");
  await expect(
    page
      .locator(".club-card")
      .first()
      .getByRole("button", { name: "Voir le club" }),
  ).toBeVisible();
  const search = page.getByRole("searchbox", {
    name: "Quel club cherches-tu ?",
  });
  await search.fill("horizon");
  await expect(page.locator(".club-card")).toHaveCount(1);
  await search.fill("numero coach");
  await expect(page.locator(".club-card")).toHaveCount(5);
  await search.fill("secretaire");
  await expect(page.locator(".club-card")).toHaveCount(5);
  await page.getByRole("button", { name: "Filtres", exact: true }).click();
  await page
    .getByRole("combobox", { name: "Coordonnées", exact: true })
    .selectOption("phone");
  await expect(page.locator(".club-card")).toHaveCount(2);
  await scanPage(page);
  await page.getByRole("button", { name: "Filtres 1", exact: true }).click();
  await expect(
    page.getByRole("combobox", { name: "Coordonnées", exact: true }),
  ).toBeHidden();
  await page
    .getByRole("button", { name: "Retirer le filtre Téléphone" })
    .click();
  await expect(page.locator(".club-card")).toHaveCount(5);
});

test("A contact is shown by their role, never by an invented face", async ({ page }) => {
  await page.goto("/app/#network");
  await page.getByRole("button", { name: "Voir le club" }).first().click();
  await expect(page.locator(".connection-card .role-mark").first()).toBeVisible();
  await expect(page.locator(".nm-mascot")).toHaveCount(0);
});

test("Clubs and agents switch in place, cards show rarity and compatibility", async ({ page }) => {
  // An agency the team added in the admin, with its founder and one agent.
  const person = (id: string, role: string) => ({
    id, clubId: "agence-test", tier: "classic", character: "director", channel: "phone", role,
    region: "Île-de-France", level: "", category: "", cost: 2, initials: "AT", color: "mint",
  });
  await page.route("**/api/content/", (route) =>
    route.fulfill({
      json: {
        opportunities: [],
        clubs: [{ id: "agence-test", name: "Agence Test", initials: "AT", region: "Île-de-France", city: "Paris", kind: "agency", players: 42, championships: ["national", "regional-1"] }],
        contacts: [person("agent-1", "Fondateur"), person("agent-2", "Agent sportif")],
        guides: [],
        hidden: { opportunity: [], club: [], contact: [], guide: [] },
      },
    }),
  );
  await page.goto("/app/#network");
  const horizon = page.locator(".club-card", { hasText: "FC Horizon" });
  await expect(horizon).toHaveClass(/rarity-legendary/);
  await expect(horizon.getByRole("img", { name: "Rareté : Légendaire, 5 sur 5" })).toBeVisible();
  // Default profile: 19 years old in Île-de-France.
  await expect(horizon.getByRole("img", { name: "75 % compatible avec ton profil" })).toBeVisible();
  // An agency is never listed or counted among the clubs.
  await expect(page.locator(".club-card")).toHaveCount(7);
  await expect(page.locator(".club-card", { hasText: "Agence Test" })).toHaveCount(0);

  const clubsButton = page.getByRole("button", { name: "Clubs", exact: true });
  const agentsButton = page.getByRole("button", { name: "Agents", exact: true });
  await expect(clubsButton).toHaveAttribute("aria-pressed", "true");
  await agentsButton.click();
  await expect(agentsButton).toHaveAttribute("aria-pressed", "true");
  await expect(page).toHaveURL(/#network$/);
  const card = page.locator(".club-card");
  await expect(card).toHaveCount(1);
  await expect(card).toContainText("Agence Test");
  await expect(card).toContainText("42 joueurs représentés");
  await expect(card).toContainText("2 agents");
  await expect(card.getByRole("list", { name: "Championnats des joueurs représentés" }).getByRole("listitem")).toHaveCount(2);
  await scanPage(page);

  await card.click();
  const header = page.locator(".club-header");
  await expect(header).toContainText("2agents");
  await expect(header).toContainText("42joueurs");
  await expect(header).toContainText("Championnats des joueurs représentés");
  await expect(page.locator(".team-band")).toHaveCount(2);
  await expect(page.locator(".team-band").first()).toContainText("Directeur / Fondateur");
  await expect(page.locator(".team-band").nth(1)).toContainText("Agents");
  await scanPage(page);
  await page.getByRole("button", { name: "Toutes les agences" }).click();
});

test("A club page shows one band per team, with the roles still to find", async ({ page }) => {
  await page.goto("/app/#network");
  await page
    .locator(".club-card", { hasText: "FC Horizon" })
    .getByRole("button", { name: /Voir le club/ })
    .click();
  const header = page.locator(".club-header");
  await expect(header).toContainText("4contacts");
  await expect(header).toContainText("1équipe");
  await expect(header.getByRole("img", { name: /compatible avec ton profil/ })).toBeVisible();
  const bands = page.locator(".team-band");
  await expect(bands).toHaveCount(2);
  await expect(bands.nth(0).locator(".team-band-head h3")).toHaveText("Tout le club");
  const seniors = bands.nth(1);
  await expect(seniors.locator(".team-band-head h3")).toHaveText("Équipe Seniors");
  await expect(seniors.locator(".connection-card")).toHaveCount(3);
  await expect(seniors.locator(".team-band-missing")).toHaveText([
    /Entraîneur adjoint.*Contact à identifier/,
    /Kiné.*Contact à identifier/,
  ]);
  await scanPage(page);
});

test("Without age nor region, no compatibility is invented", async ({ page }) => {
  await page.addInitScript(
    (state) =>
      localStorage.setItem("nextmove.prototype.v1", JSON.stringify(state)),
    { ...initialState, profile: { ...initialState.profile, age: "", region: "" } },
  );
  await page.goto("/app/#network");
  const horizon = page.locator(".club-card", { hasText: "FC Horizon" });
  await expect(horizon).toContainText("Complète ton profil");
  await expect(horizon.getByRole("img", { name: /compatible/ })).toHaveCount(0);
});
