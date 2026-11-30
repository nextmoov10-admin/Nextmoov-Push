import { test, expect, openProfile } from "./fixtures";

test("Logo keeps its height and proportions when the desktop menu must scroll", async ({
  page,
}) => {
  for (const height of [600, 768, 900]) {
    await page.setViewportSize({ width: 1366, height });
    await page.goto("/app/");
    const logo = page.locator(".brand");
    await expect(logo).toBeVisible();
    const box = await logo.boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(28);
    const image = await logo.locator("img").boundingBox();
    expect(image!.width / image!.height).toBeCloseTo(360 / 119, 1);
    expect(image!.y).toBeGreaterThanOrEqual(0);
  }
});

test("All five sections and the personal space are reachable directly on mobile", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/app/");
  const nav = page.getByRole("navigation", { name: "Navigation mobile" });
  await expect(nav.getByRole("button")).toHaveCount(5);
  for (const [name, view] of [
    ["Accueil", "dashboard"],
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
  // The bubble goes straight to the profile, without a window in between.
  await openProfile(page);
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect(page).toHaveURL(/#profile$/);
  await nav.getByRole("button", { name: "Opportunités", exact: true }).click();
  await page
    .getByRole("button", { name: "Mes favoris (0)", exact: true })
    .click();
  // Favourites are a section of Mes démarches, not a page of their own.
  await expect(page).toHaveURL(/#journey$/);
  await expect(page.getByRole("heading", { name: "Mes favoris" })).toBeInViewport();
});

test("Browser back returns home and closes an open window", async ({
  page,
}) => {
  await page.goto("/app/");
  const target = page.getByRole("button", { name: "Explorer le réseau" });
  await target.click();
  await expect(page.locator(".network-page")).toBeVisible();
  await page.getByRole("button", { name: /^Portefeuille/ }).click();
  await expect(page.locator("dialog[open]")).toBeVisible();
  await page.goBack();
  await expect(page.locator(".nm-dashboard")).toBeVisible();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
});

test("An unknown address opens the home page", async ({ page }) => {
  await page.goto("/app/#constructor");
  await expect(page.locator(".nm-dashboard")).toBeVisible();
});

test("Guide numbers stay clear of their titles at every width", async ({
  page,
}) => {
  await page.goto("/app/#guides");
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const number = await page
      .locator(".guide-card-art > span")
      .first()
      .evaluate((el) => {
        const range = document.createRange();
        range.selectNodeContents(el);
        const { right, bottom } = range.getBoundingClientRect();
        return { right, bottom };
      });
    const title = await page.locator(".guide-card h3").first().boundingBox();
    expect(
      number.right <= title!.x || number.bottom <= title!.y,
      `chevauchement à ${width}px`,
    ).toBe(true);
  }
});

test("Journey sections keep their spacing and the site has an icon", async ({
  page,
  request,
}) => {
  await page.goto("/app/#opportunities");
  await page
    .locator(".swipe-surface")
    .getByRole("button", { name: "Découvrir", exact: true })
    .click();
  await page.getByRole("button", { name: "Tester la candidature" }).click();
  await page.goto("/app/#journey");
  await expect(page.locator(".activity-list")).toBeVisible();
  const list = await page.locator(".activity-list").first().boundingBox();
  const heading = await page
    .getByRole("heading", { name: "Mes prises de contact" })
    .boundingBox();
  expect(heading!.y - (list!.y + list!.height)).toBeGreaterThanOrEqual(24);
  const html = await page.content();
  const href = html.match(/rel="icon" href="([^"]+)"/)?.[1];
  expect(href).toBeTruthy();
  expect((await request.get(href!)).status()).toBe(200);
});

test("An old favourites link lands on the favourites of Mes démarches", async ({
  page,
}) => {
  await page.goto("/app/#favorites");
  await expect(
    page.getByRole("heading", { name: "Aucune opportunité enregistrée." }),
  ).toBeVisible();
  await expect(page).toHaveURL(/#journey$/);
  await expect(page.getByRole("heading", { level: 1, name: "Mes démarches." })).toBeVisible();
  await expect(page.getByRole("button", { name: "Mes favoris", exact: true })).toHaveCount(0);
});

test("The network comes first in both menus", async ({ page }) => {
  await page.goto("/app/");
  const menu =
    page.viewportSize()!.width > 760 ? ".sidebar nav" : ".mobile-nav";
  await expect(page.locator(`${menu} button`)).toHaveCount(5);
  await expect(page.locator(`${menu} button`).nth(0)).toContainText("Accueil");
  await expect(page.locator(`${menu} button`).nth(1)).toContainText("Réseau");
  await expect(page.locator(`${menu} button`).nth(2)).toContainText(
    "Opportunités",
  );
});

test("The home page leads with a club carousel and ends on opportunities", async ({
  page,
}) => {
  await page.goto("/app/");
  const carousel = page.locator(".club-carousel");
  await expect(carousel.locator(".club-card")).toHaveCount(6);
  await expect(page.locator(".nm-dashboard .opportunity-card")).toHaveCount(0);
  const track = carousel.locator(".club-carousel-track");
  const overflow = await track.evaluate(
    (el) => el.scrollWidth > el.clientWidth,
  );
  expect(overflow).toBe(true);

  await carousel
    .locator(".club-card")
    .first()
    .getByRole("button", { name: "Voir le club" })
    .click();
  await expect(page.locator(".club-header")).toContainText("FC Horizon");
  await page.goBack();

  await page
    .getByRole("button", { name: "Explorer les opportunités", exact: true })
    .click();
  await expect(page.locator(".opportunity-swipe")).toBeVisible();
  await page.goBack();
  await page.getByRole("button", { name: "Explorer le réseau" }).click();
  await expect(page.locator(".network-page")).toBeVisible();
});

test("Carousel arrows move through the contacts on a large screen", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/app/");
  const track = page.locator(".club-carousel-track");
  const previous = page.getByRole("button", { name: "Clubs précédents" });
  await expect(previous).toBeDisabled();
  await page.getByRole("button", { name: "Clubs suivants" }).click();
  await expect
    .poll(() => track.evaluate((el) => el.scrollLeft))
    .toBeGreaterThan(0);
  await expect(previous).toBeEnabled();
});

test("The home page shows the network at a glance and leads everywhere", async ({ page, isMobile }) => {
  await page.goto("/app/");
  await expect(page.getByRole("heading", { name: "Ton prochain club ne viendra pas te chercher." })).toBeVisible();
  // Real figures of the catalogue, never invented ones.
  await expect(page.locator(".home-chip.is-clubs")).toContainText("7");
  await expect(page.locator(".home-chip.is-contacts")).toContainText("21");
  await expect(page.locator(".home-stats dl > div")).toHaveCount(4);
  // The profile tile is for wide screens; on a phone the profile sits just below.
  await expect(page.locator(".home-progress")).toBeVisible({ visible: !isMobile });
  await expect(page.locator(".home-profile")).toBeVisible({ visible: isMobile });

  const shortcuts = page.getByRole("navigation", { name: "Accès rapides" });
  await shortcuts.getByRole("button", { name: "Contacter un agent" }).click();
  await expect(page).toHaveURL(/#network$/);
  await expect(page.getByRole("button", { name: "Agents", exact: true })).toHaveAttribute("aria-pressed", "true");
  // Coming back through the menu shows the clubs again.
  await page.goto("/app/");
  await shortcuts.getByRole("button", { name: "Rechercher un club" }).click();
  await expect(page.getByRole("button", { name: "Clubs", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.goto("/app/");
  await shortcuts.getByRole("button", { name: "Suivre mes démarches" }).click();
  await expect(page).toHaveURL(/#journey$/);
  await page.goto("/app/");
  await shortcuts.getByRole("button", { name: "Voir les opportunités" }).click();
  await expect(page).toHaveURL(/#opportunities$/);
});
