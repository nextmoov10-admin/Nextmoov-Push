import AxeBuilder from "@axe-core/playwright";
import { test, expect } from "./fixtures";
import { freeAccount, mockBilling } from "./fixtures";

test("The sales page sells, passes axe and never overflows", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("ne viendra pas te chercher");
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow, `${width}px`).toBeLessThanOrEqual(0);
  }
  const scan = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(scan.violations.map((v) => v.id)).toEqual([]);
});

test("Every button of the page leads to the search, none to a price", async ({ page }) => {
  await page.goto("/");
  const links = await page
    .locator("header a, main a")
    .evaluateAll((all) => all.map((a) => a.getAttribute("href")!.replace(/\?.*/, "")));
  // The menu scrolls the page; everything else opens the search or the sign-in.
  for (const href of links)
    expect(["/", "#comment", "#clubs", "#tarifs", "/connexion/", "/decouvrir/"], href).toContain(href);
  expect(links.filter((href) => href === "/decouvrir/").length).toBeGreaterThanOrEqual(8);
  await page
    .getByRole("article", { name: "Offre Medium" })
    .getByRole("link", { name: "Débloquer mon premier contact" })
    .click();
  await expect(page).toHaveURL(/\/decouvrir\/$/);
});

test("Old app links still reach the app", async ({ page }) => {
  await page.goto("/#network");
  await expect(page).toHaveURL(/\/app\/#network$/);
});

test("An offer chosen before sign-up continues to the payment", async ({ page }) => {
  await page.goto("/connexion/?offre=medium");
  await expect(page.locator(".auth-offer")).toContainText("Medium");
  const billing = await mockBilling(page, freeAccount);
  await page.goto("/app/");
  await expect(page).toHaveURL(/\/stripe-test\/$/);
  expect(billing.checkouts).toEqual([{ product: "medium" }]);
  await page.goBack();
  await expect(page).toHaveURL(/\/app\//);
  await expect(page.locator(".offer-intent")).toHaveCount(0);
  expect(billing.checkouts).toHaveLength(1);
});

test("A bad offer in the link is ignored", async ({ page }) => {
  await page.goto("/connexion/?offre=gratuit-a-vie");
  await expect(page.locator(".auth-offer")).toHaveCount(0);
  const saved = await page.evaluate(() =>
    localStorage.getItem("nextmove.offer.intent"),
  );
  expect(saved).toBeNull();
});

test("With motion on, nothing stays hidden and the numbers land right", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  await expect(page.locator(".lp-motion")).toBeVisible();
  const height = await page.evaluate(() => document.body.scrollHeight);
  for (let y = 0; y < height; y += 400) {
    await page.evaluate((top) => window.scrollTo({ top, behavior: "instant" }), y);
    await page.waitForTimeout(60);
  }
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          [...document.querySelectorAll("[data-reveal]")].filter(
            (el) => getComputedStyle(el).opacity !== "1",
          ).length,
      ),
    )
    .toBe(0);
  for (const stat of await page.locator("[data-count]").all())
    await expect(stat).toHaveText((await stat.getAttribute("data-count"))!);
});

test("The offer reads in contacts: one Move, one contact, and no top-up on the page", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "1 Move = 1 contact débloqué." })).toBeVisible();
  const medium = page.getByRole("article", { name: "Offre Medium" });
  await expect(medium.locator(".lp-plan-moves")).toContainText("20 Moves");
  await expect(medium.locator(".lp-plan-moves")).toContainText(/\d+ contacts/);
  await expect(page.locator(".lp-packs")).toHaveCount(0);
  // Nothing announces a part of the product that is not there yet.
  await expect(page.locator("main")).not.toContainText(/bientôt/i);
  const title = (await page.getByRole("heading", { name: "Les questions qu’on nous pose." }).boundingBox())!;
  const list = (await page.locator(".lp-faq details").first().boundingBox())!;
  expect(title.y + title.height).toBeLessThanOrEqual(list.y);
});

test("The saving note sits clear of the plan cards", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto("/");
  const note = (await page.locator(".lp-saving-note").boundingBox())!;
  for (const plan of await page.locator(".lp-plan").all()) {
    const box = (await plan.boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(note.y);
  }
});

test("The hero shows title, button and reassurance on the first screen", async ({ page }) => {
  for (const [width, height] of [
    [390, 844],
    [820, 1100],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    const hero = page.locator(".sp-hero");
    // First step of the path: the button opens the clubs, and says how many there are.
    const button = hero.getByRole("link", { name: /^Voir les \d+ clubs/ });
    await expect(button).toBeInViewport({ ratio: 1 });
    await expect(hero.locator(".sp-find-note")).toBeInViewport({ ratio: 1 });
    // The championships and cups players aim for; no contact card any more.
    await expect(hero.getByRole("list", { name: "Les championnats, coupes et ligues que visent les joueurs" }).getByRole("listitem")).toHaveCount(6);
    // Picking a level carries it into the search.
    // The emblems follow the level: the regional leagues, then the championships abroad.
    await hero.getByRole("button", { name: "Régional", exact: true }).click();
    await expect(hero.getByRole("img", { name: "Ligue de football d’Occitanie" })).toBeVisible();
    await hero.getByRole("button", { name: "Étranger", exact: true }).click();
    await expect(hero.getByRole("img", { name: "LaLiga (Espagne)" })).toBeVisible();
    await expect(hero.getByRole("list", { name: "Les championnats, coupes et ligues que visent les joueurs" }).getByRole("listitem")).toHaveCount(5);
    // No foreign club yet in the fictional catalogue: the page says they are coming, and promises none.
    await expect(hero.locator(".sp-find-note")).toContainText("Les clubs étrangers arrivent dans le Réseau");
    await hero.getByRole("button", { name: "National", exact: true }).click();
    await expect(hero.getByRole("img", { name: "National 2" })).toBeVisible();
    await hero.getByRole("link", { name: /^Voir (les \d+ clubs|le club|tous les clubs)/ }).click();
    await expect(page).toHaveURL(/\/decouvrir\/\?niveau=national$/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("National");
    await expect(page.getByRole("group", { name: "Catégorie" }).getByRole("button")).toHaveCount(8);
  }
});

test("The numbers count up to their real value", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  await expect(page.locator(".lp-motion")).toBeVisible();
  const stat = page.locator("[data-count]").first();
  const end = (await stat.getAttribute("data-count"))!;
  await stat.scrollIntoViewIfNeeded();
  await expect(stat).toHaveText(end);
  await expect(page.locator(".sp-stats > div")).toHaveCount(3);
});

test("One button everywhere, no invented proof, no coordinate in the screens' text", async ({
  page,
}) => {
  await page.goto("/");
  expect(
    await page.getByRole("link", { name: "Débloquer mon premier contact" }).count(),
  ).toBeGreaterThanOrEqual(6);
  // Testimonials stay out until real ones exist.
  await expect(page.locator("#temoignages")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Témoignages" })).toHaveCount(0);
  await expect(page.locator("#fondateurs .sp-people li")).toHaveCount(3);
  const text = await page.locator("main").innerText();
  expect(text).not.toMatch(/@[a-z0-9-]+\.[a-z]{2,}/i);
  expect(text).not.toMatch(/\b0[1-9](?:[ .-]?\d{2}){4}\b/);
});

test("Every image of the page loads", async ({ page }) => {
  await page.goto("/");
  // Lazy images load when they come near the screen.
  for (const image of await page.locator("img:visible").all()) await image.scrollIntoViewIfNeeded();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          [...document.images].filter((i) => {
            // Portraits cut off by the screen edge on phones are never fetched, nor seen.
            const box = i.getBoundingClientRect();
            const onScreen = box.right > 0 && box.left < innerWidth;
            return onScreen && (!i.complete || i.naturalWidth === 0);
          }).length,
      ),
      { timeout: 15000 },
    )
    .toBe(0);
});

