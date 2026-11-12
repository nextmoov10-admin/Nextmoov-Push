import AxeBuilder from "@axe-core/playwright";
import { test, expect } from "./fixtures";
import { freeAccount, mockBilling } from "./fixtures";

test("The sales page sells, passes axe and never overflows", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("hasard");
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

test("Each offer leads to sign-up with that offer", async ({ page }) => {
  await page.goto("/");
  await page
    .getByRole("article", { name: "Offre Medium" })
    .getByRole("link", { name: "Prendre Medium" })
    .click();
  await expect(page).toHaveURL(/\/connexion\/\?offre=medium$/);
  await expect(page.locator(".auth-offer")).toContainText("Medium");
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

test("The demo can be driven and paused, and shows no real coordinate", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  await page.getByRole("button", { name: "2. Débloque" }).click();
  await expect(page.locator(".demo-contact").first()).toBeVisible();
  await page.getByRole("button", { name: "Mettre la démonstration en pause" }).click();
  const moving = page.locator(".demo-steps b").nth(1);
  const before = await moving.getAttribute("style");
  await page.waitForTimeout(300);
  expect(await moving.getAttribute("style")).toBe(before);
  await page.getByRole("button", { name: "3. Agis" }).click();
  await expect(page.locator(".demo-revealed")).toBeVisible();
  const text = await page.locator(".demo").innerText();
  expect(text).not.toMatch(/@[a-z0-9-]+\.[a-z]{2,}/i);
  expect(text).not.toMatch(/\b0[1-9](?:[ .-]?\d{2}){4}\b/);
});

test("Without motion the demo is complete and still", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".demo-club.is-hit")).toBeVisible();
  await expect(page.locator(".demo-cursor")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Mettre la démonstration en pause" }),
  ).toHaveCount(0);
});

test("The hero reads title, demo, buttons, all on the first screen", async ({ page }) => {
  for (const [width, height] of [
    [390, 700],
    [1366, 680],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    const title = (await page.locator(".lp-hero h1").boundingBox())!;
    const subtitle = (await page.locator(".lp-hero .lp-wrap > p").boundingBox())!;
    const demo = (await page.locator(".demo").boundingBox())!;
    const offer = page.locator(".lp-actions").getByRole("link", { name: "Choisir mon offre" });
    const clubs = page.locator(".lp-actions").getByRole("link", { name: "Voir les clubs" });
    const button = (await offer.boundingBox())!;
    expect(title.y + title.height).toBeLessThanOrEqual(subtitle.y);
    expect(subtitle.y + subtitle.height).toBeLessThanOrEqual(demo.y);
    expect(demo.y + demo.height).toBeLessThanOrEqual(button.y);
    expect(button.y + button.height, `${width}x${height}`).toBeLessThanOrEqual(height);
    await expect(clubs).toBeInViewport({ ratio: 1 });
  }
});

test("The numbers count up to their real value, with no list of clubs", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  await expect(page.locator(".lp-motion")).toBeVisible();
  const stat = page.locator("[data-count]").first();
  const end = (await stat.getAttribute("data-count"))!;
  await stat.scrollIntoViewIfNeeded();
  await expect(stat).toHaveText(end);
  await expect(page.locator(".lp-stats p")).toHaveCount(0);
  await expect(page.locator(".lp-stats dl > div")).toHaveCount(3);
});

test("Every demo scene fits its window, nothing is cut", async ({ page }) => {
  for (const [width, height] of [
    [390, 700],
    [1366, 680],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    for (const step of ["1. Choisis", "2. Débloque", "3. Agis"]) {
      await page.getByRole("button", { name: step }).click();
      const cut = await page
        .locator(".demo-scene")
        .evaluate((scene) => scene.scrollHeight - scene.clientHeight);
      expect(cut, `${step} at ${width}x${height}`).toBeLessThanOrEqual(0);
    }
  }
});

test("Prices stay right: saving against top-ups, one icon per pack, centered FAQ", async ({
  page,
}) => {
  await page.goto("/");
  const medium = page.getByRole("article", { name: "Offre Medium" });
  await expect(medium.locator(".lp-plan-moves")).toContainText("20 Moves");
  await expect(medium.locator(".lp-plan-moves")).toContainText("0,75 €");
  await expect(medium.locator(".lp-plan-moves")).toContainText("−25 %");
  await expect(page.locator(".lp-packs a")).toHaveCount(3);
  await expect(page.locator(".lp-pack-icon svg")).toHaveCount(3);
  await page.locator(".lp-packs a").first().click();
  await expect(page).toHaveURL(/\/connexion\/\?offre=pack_10$/);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "À toi de jouer" })).toHaveCount(0);
  const title = (await page.getByRole("heading", { name: "Questions fréquentes" }).boundingBox())!;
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

test("The move follows the scroll down to the offers, and blocks nothing", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  const head = page.locator(".lp-move-head");
  const y = async () =>
    Number(/translate\(\S+ ([\d.]+)\)/.exec((await head.getAttribute("transform")) ?? "")?.[1] ?? 0);
  await page.locator(".lp-compare").scrollIntoViewIfNeeded();
  await expect.poll(y).toBeGreaterThan(0);
  const before = await y();
  await page.evaluate(() => {
    const heading = document.querySelector("#tarifs .lp-head")!;
    window.scrollTo({ top: heading.getBoundingClientRect().top + scrollY - 100, behavior: "instant" });
  });
  await expect.poll(y).toBeGreaterThan(before);
  // Measured once the heading has finished rising into place.
  await expect
    .poll(async () => {
      const tips = await page.locator("#tarifs .lp-head").boundingBox();
      const top = await page.locator(".lp-pitch").boundingBox();
      return Math.abs(top!.y + (await y()) - (tips!.y - 14));
    })
    .toBeLessThan(4);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await page.getByRole("link", { name: "Créer mon compte" }).click();
  await expect(page).toHaveURL(/\/connexion\/$/);
});

test("Without motion the route is simply drawn, with no moving ball", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".lp-move-base")).toHaveAttribute("d", /^M/);
  await expect(page.locator(".lp-move-head")).toHaveCSS("opacity", "0");
});
