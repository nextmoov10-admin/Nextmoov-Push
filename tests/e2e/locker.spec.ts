import { test, expect, mockBilling, subscriber } from "./fixtures";
import AxeBuilder from "@axe-core/playwright";

test("Each object of the locker room opens its guide", async ({ page }) => {
  await mockBilling(page, subscriber("medium", { balance: 20 }));
  await page.route("**/api/guides/*", (route) =>
    route.fulfill({ json: { paragraphs: ["Texte du guide."] } }),
  );
  await page.goto("/app/#guides");
  await expect(page.getByRole("heading", { level: 1, name: "Le vestiaire." })).toBeVisible();
  const scene = page.locator(".vest-scene");
  await expect(scene.locator(".vest-spot > button")).toHaveCount(5);

  for (const [object, title] of [
    ["Maillot", "Bien choisir sa tenue pour performer."],
    ["Mental", "Garder le bon état d’esprit, même sans réponse."],
    ["Nutrition", "Bien manger et bien boire avant un match."],
    ["Short", "Jouer libéré le jour d’un essai."],
    ["Chaussures", "Choisir les bons crampons selon le terrain."],
  ]) {
    const spot = scene.getByRole("button", { name: new RegExp(`^${object} :`) });
    await spot.scrollIntoViewIfNeeded();
    await expect(spot).toBeInViewport();
    await spot.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("heading", { name: title })).toBeVisible();
    await expect(dialog).toContainText("Texte du guide.");
    await page.getByRole("button", { name: "Fermer", exact: true }).click();
  }

  // A finished guide shows on its object.
  await scene.getByRole("button", { name: /^Maillot :/ }).click();
  await page.getByRole("button", { name: "Marquer ce guide comme terminé" }).click();
  await page.getByRole("button", { name: "Fermer", exact: true }).click();
  await expect(scene.getByRole("button", { name: /^Maillot :.*Guide terminé\.$/ })).toBeVisible();

  await page.getByRole("button", { name: /Conseil du moment/ }).click();
  await expect(page.getByRole("dialog")).toContainText("Le jour J commence bien avant");
});

test("Categories and the search narrow the list of guides", async ({ page }) => {
  await page.goto("/app/#guides");
  const cards = page.locator(".guide-card");
  await expect(cards).toHaveCount(8);
  await expect(page.locator(".vest-cat")).toHaveCount(5);

  const mental = page.getByRole("button", { name: /^Mental/ }).and(page.locator(".vest-cat"));
  await mental.click();
  await expect(mental).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("heading", { name: "Guides Mental" })).toBeVisible();
  await expect(cards).toHaveCount(2);
  await expect(cards.first()).toContainText("Le jour J commence bien avant");

  // A theme without any guide yet cannot be opened.
  await expect(page.locator(".vest-cat", { hasText: "Tactique" })).toBeDisabled();
  await expect(page.locator(".vest-cat", { hasText: "Tactique" })).toContainText("Bientôt");

  await page.getByRole("button", { name: "Voir toutes les catégories" }).click();
  await expect(cards).toHaveCount(8);
  await expect(mental).toHaveAttribute("aria-pressed", "false");

  const search = page.getByRole("searchbox", { name: "Rechercher un conseil" });
  await search.fill("crampon");
  await expect(cards).toHaveCount(1);
  await expect(cards).toContainText("Choisir les bons crampons");
  await search.fill("zzz");
  await expect(page.getByRole("heading", { name: "Aucun guide pour cette recherche." })).toBeVisible();
  await page.getByRole("button", { name: "Tout afficher" }).click();
  await expect(cards).toHaveCount(8);
});

test("The locker room passes axe and never overflows, from 320 to 1440 px", async ({ page }) => {
  await page.goto("/app/#guides");
  await expect(page.locator(".vest-dot").first()).toBeVisible();
  // A visitor sees that the featured guide needs an offer.
  await expect(page.locator(".vest-feature")).toContainText("Medium et Premium");
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, `locker at ${width}`).toBeLessThanOrEqual(0);
    // Every point stays fully inside the picture.
    const clipped = await page.evaluate(() => {
      const scene = document.querySelector(".vest-scene")!.getBoundingClientRect();
      return [...document.querySelectorAll(".vest-dot")].filter((dot) => {
        const r = dot.getBoundingClientRect();
        return r.left < scene.left || r.right > scene.right || r.top < scene.top || r.bottom > scene.bottom;
      }).length;
    });
    expect(clipped, `points at ${width}`).toBe(0);
  }
  const scan = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(scan.violations.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.failureSummary) }))).toEqual([]);
});

test("Points sit at the same place on the picture on every screen, and nothing overlaps", async ({ page }) => {
  await page.goto("/app/#guides");
  await expect(page.locator(".vest-dot").first()).toBeVisible();
  const measure = () =>
    page.evaluate(() => {
      const img = document.querySelector(".vest-canvas img")!.getBoundingClientRect();
      const box = (el: Element) => {
        const r = el.getBoundingClientRect();
        return { l: r.left, t: r.top, r: r.right, b: r.bottom };
      };
      const dots = [...document.querySelectorAll(".vest-dot")].map(box);
      const labels = [...document.querySelectorAll(".vest-label")].map(box);
      const hit = (a: ReturnType<typeof box>, b: ReturnType<typeof box>) =>
        a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
      let overlaps = 0;
      labels.forEach((a, i) => {
        labels.forEach((b, j) => {
          if (j > i && hit(a, b)) overlaps++;
        });
        dots.forEach((d, j) => {
          if (j !== i && hit(a, d)) overlaps++;
        });
      });
      const scene = document.querySelector(".vest-scene")!.getBoundingClientRect();
      const outside = labels.filter((l) => l.l < scene.left || l.r > scene.right).length;
      return {
        // Centre of each point, as a share of the picture.
        at: dots.map((d) => [
          Math.round((((d.l + d.r) / 2 - img.left) / img.width) * 1000) / 10,
          Math.round((((d.t + d.b) / 2 - img.top) / img.height) * 1000) / 10,
        ]),
        overlaps,
        outside,
      };
    });
  await page.setViewportSize({ width: 1440, height: 900 });
  const desktop = await measure();
  expect(desktop.overlaps, "desktop").toBe(0);
  for (const width of [320, 360, 390, 430, 768, 1024]) {
    await page.setViewportSize({ width, height: 800 });
    const now = await measure();
    expect(now.overlaps, `overlaps at ${width}`).toBe(0);
    expect(now.outside, `labels cut at ${width}`).toBe(0);
    now.at.forEach(([x, y], i) => {
      expect(Math.abs(x - desktop.at[i][0]), `point ${i} x at ${width}`).toBeLessThanOrEqual(0.6);
      expect(Math.abs(y - desktop.at[i][1]), `point ${i} y at ${width}`).toBeLessThanOrEqual(0.6);
    });
  }
});
