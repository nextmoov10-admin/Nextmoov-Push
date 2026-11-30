import { test, expect } from "./fixtures";
import type { Page } from "@playwright/test";

async function gesture(page: Page, dx: number, dy = 0, cancel = false) {
  const card = page.locator(".swipe-surface");
  await card.scrollIntoViewIfNeeded();
  const box = await card.boundingBox();
  if (!box) throw new Error("Missing opportunity card");
  const x = box.x + box.width / 2;
  const y = box.y + 80;
  // Dispatch touch pointer events to exercise intent, threshold and cancellation.
  await card.dispatchEvent("pointerdown", {
    pointerId: 1,
    isPrimary: true,
    pointerType: "touch",
    button: 0,
    clientX: x,
    clientY: y,
  });
  await card.dispatchEvent("pointermove", {
    pointerId: 1,
    isPrimary: true,
    pointerType: "touch",
    clientX: x + dx,
    clientY: y + dy,
  });
  await card.dispatchEvent(cancel ? "pointercancel" : "pointerup", {
    pointerId: 1,
    isPrimary: true,
    pointerType: "touch",
    clientX: x + dx,
    clientY: y + dy,
  });
}

test("Swiping right opens the purchase, the bookmark saves, and neither spends", async ({
  page,
}) => {
  await page.goto("/app/#opportunities");
  await expect(page.locator(".swipe-peek")).toHaveCount(3);
  await gesture(page, 130);
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Tester la candidature" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Fermer", exact: true }).click();
  await expect(page.locator(".opportunity-card")).toContainText("FC Horizon");
  await expect(
    page.getByRole("button", {
      name: "Portefeuille : 20 Moves de démonstration",
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Mes favoris (0)", exact: true }),
  ).toBeVisible();

  await page
    .getByRole("button", { name: "Ajouter FC Horizon aux favoris" })
    .click();
  await expect(
    page.getByRole("button", { name: "Retirer FC Horizon des favoris" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Non", exact: true }).click();
  await expect(page.locator(".opportunity-card")).toContainText(
    "Stage Performance",
  );
  await page.getByRole("button", { name: "Annuler le dernier choix" }).click();
  await expect(
    page.getByRole("button", { name: "Retirer FC Horizon des favoris" }),
  ).toBeVisible();
  await page.reload();
  await page
    .getByRole("button", { name: "Mes favoris (1)", exact: true })
    .click();
  await expect(page.locator(".opportunity-card")).toHaveCount(1);
});

test("The Candidater button buys and a bought offer leaves the deck", async ({
  page,
}) => {
  await page.goto("/app/#opportunities");
  await page.getByRole("button", { name: "Candidater", exact: true }).click();
  await page.getByRole("button", { name: "Tester la candidature" }).click();
  await page.getByRole("button", { name: "Fermer", exact: true }).click();
  await expect(page.locator(".opportunity-card")).toContainText(
    "Stage Performance",
  );
  await expect(
    page.getByRole("button", {
      name: "Portefeuille : 16 Moves de démonstration",
    }),
  ).toBeVisible();
});

test("All opportunities can be passed, undone and replayed", async ({
  page,
}) => {
  await page.goto("/app/#opportunities");
  await gesture(page, -130);
  await expect(page.locator(".opportunity-card")).toContainText(
    "Stage Performance",
  );
  await page.getByRole("button", { name: "Non", exact: true }).click();
  await expect(page.locator(".opportunity-card")).toContainText(
    "Union Atlantique",
  );
  await page.getByRole("button", { name: "Non", exact: true }).click();
  await expect(page.locator(".opportunity-card")).toContainText(
    "Sporting des Alpes",
  );
  await page.getByRole("button", { name: "Non", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "À toi de jouer." }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Annuler le dernier choix" }).click();
  await expect(page.locator(".opportunity-card")).toContainText(
    "Sporting des Alpes",
  );
  await page.getByRole("button", { name: "Non", exact: true }).click();
  await page.getByRole("button", { name: "Revoir les opportunités" }).click();
  await expect(page.locator(".opportunity-card")).toContainText("FC Horizon");
});

test("Short, vertical and cancelled gestures never make a decision", async ({
  page,
}) => {
  await page.goto("/app/#opportunities");
  for (const [dx, dy, cancel] of [
    [20, 0, false],
    [130, 200, false],
    [130, 0, true],
  ] as const) {
    await gesture(page, dx, dy, cancel);
    await expect(page.locator(".opportunity-card")).toContainText("FC Horizon");
    await expect(
      page.getByRole("button", { name: "Mes favoris (0)", exact: true }),
    ).toBeVisible();
  }
  await page
    .locator(".opportunity-card")
    .getByRole("button", { name: "Découvrir", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Tester la candidature" }),
  ).toBeVisible();
});

test("Real horizontal drag keeps the card and touch scrolling stays vertical", async ({
  page,
  isMobile,
}) => {
  await page.goto("/app/#opportunities");
  const surface = page.locator(".swipe-surface");
  await surface.scrollIntoViewIfNeeded();
  const box = (await surface.boundingBox())!;
  const x = box.x + box.width * 0.5;
  const y = box.y + 85;
  if (isMobile) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x, y }],
    });
    for (let step = 1; step <= 8; step++) {
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x: x - step * 16, y }],
      });
    }
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await expect(page.locator(".opportunity-card")).toContainText(
      "Stage Performance",
    );
    const before = await page.evaluate(() => window.scrollY);
    const nextBox = (await surface.boundingBox())!;
    const startY = Math.min(650, nextBox.y + 240);
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x, y: startY }],
    });
    for (let step = 1; step <= 8; step++) {
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x, y: startY - step * 20 }],
      });
    }
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await expect
      .poll(() => page.evaluate(() => window.scrollY))
      .toBeGreaterThan(before);
  } else {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x - 150, y, { steps: 10 });
    await page.mouse.up();
  }
  await expect(page.locator(".opportunity-card")).toContainText(
    "Stage Performance",
  );
  await expect(
    page.getByRole("button", { name: "Mes favoris (0)", exact: true }),
  ).toBeVisible();
  await page
    .locator(".opportunity-card")
    .getByRole("button", { name: "Découvrir", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("Cards scroll one after the other without deciding anything", async ({ page, isMobile }) => {
  await page.goto("/app/#opportunities");
  const card = page.locator(".opportunity-card");
  await expect(card).toContainText("FC Horizon");
  // Upright cards: no neighbour is tilted sideways.
  const tilted = await page
    .locator(".swipe-slot")
    .evaluateAll((slots) => slots.filter((s) => /rotate\(|rotateZ/.test(getComputedStyle(s).transform)).length);
  expect(tilted).toBe(0);
  await page.locator(".swipe-peek.right").first().click();
  await expect(card).toContainText("Stage Performance");
  await page.locator(".swipe-peek.left").first().click();
  await expect(card).toContainText("FC Horizon");
  if (!isMobile) {
    await page.getByRole("button", { name: "Opportunité suivante" }).click();
    await page.getByRole("button", { name: "Opportunité suivante" }).click();
    await expect(card).toContainText("Union Atlantique");
    await page.getByRole("button", { name: "Opportunité précédente" }).click();
    await expect(card).toContainText("Stage Performance");
  }
  // Scrolling passed nothing: every card is still in the deck.
  await expect(page.locator(".swipe-slot")).toHaveCount(4);
  await expect(page.getByRole("button", { name: "Annuler le dernier choix" })).toBeDisabled();
});

test("Filters narrow the deck and the map alike", async ({ page }) => {
  await page.goto("/app/#opportunities");
  await page.getByLabel("Poste", { exact: true }).selectOption("Gardien");
  await expect(page.locator(".opportunity-card")).toContainText("Sporting des Alpes");
  await expect(page.locator(".swipe-slot")).toHaveCount(1);
  await page.getByRole("button", { name: "Carte", exact: true }).click();
  await expect(page.locator(".opp-point")).toHaveCount(1);
  // Three levels only, which a player understands at once.
  await expect(page.getByLabel("Niveau", { exact: true }).getByRole("option")).toHaveText(["Tous les niveaux", "Régional", "National", "Étranger"]);
  await page.getByLabel("Niveau", { exact: true }).selectOption("Étranger");
  await expect(page.getByRole("heading", { name: "Aucune opportunité pour ces critères." })).toBeVisible();
  await page.getByRole("button", { name: "Effacer les filtres" }).click();
  await expect(page.locator(".opp-point")).toHaveCount(4);
});

test("The map shows one point per place and leads to the offer", async ({ page }) => {
  await page.goto("/app/#opportunities");
  await page.getByRole("button", { name: "Carte", exact: true }).click();
  await expect(page).toHaveURL(/#opportunities$/);
  await expect(page.locator(".opp-point")).toHaveCount(4);
  const panel = page.locator(".opp-panel");
  await expect(panel).toContainText("FC Horizon");
  const nantes = page.getByRole("button", { name: "Union Atlantique, Recherche de profils défensifs, Nantes" });
  await nantes.click();
  await expect(nantes).toHaveAttribute("aria-pressed", "true");
  await expect(panel).toContainText("Recherche de profils défensifs");
  await expect(panel).toContainText("Mobilité en Pays de la Loire");
  await expect(page.locator(".opp-callout")).toContainText("Union Atlantique");

  // Points stay on their city while the map moves.
  const before = (await nantes.boundingBox())!;
  await page.getByRole("button", { name: "Zoomer", exact: true }).click();
  await expect.poll(async () => (await nantes.boundingBox())!.x).not.toBe(before.x);
  await page.getByRole("button", { name: /^(Centrer sur ma région|Recentrer)/ }).click();
  await page.getByRole("button", { name: "Dézoomer", exact: true }).click();

  await panel.getByRole("button", { name: "Ajouter Union Atlantique aux favoris" }).click();
  await expect(page.getByRole("button", { name: "Mes favoris (1)", exact: true })).toBeVisible();
  await panel.getByRole("button", { name: "Voir l’offre complète" }).click();
  await expect(page.getByRole("dialog")).toContainText("Union Atlantique");
  await page.getByRole("button", { name: "Fermer", exact: true }).click();
  // The view survives the window: still on the map.
  await expect(page.locator(".opp-point")).toHaveCount(4);
});

test("The map view passes axe and never overflows, from 320 to 1440 px", async ({ page }) => {
  const AxeBuilder = (await import("@axe-core/playwright")).default;
  await page.goto("/app/#opportunities");
  await page.getByRole("button", { name: "Carte", exact: true }).click();
  await expect(page.locator(".opp-point")).toHaveCount(4);
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    await expect(page.locator(".opp-point").first()).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, `map at ${width}`).toBeLessThanOrEqual(0);
  }
  const scan = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(scan.violations.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.failureSummary) }))).toEqual([]);
});

test("An opportunity opens from anywhere on its card, like a club card", async ({ page }) => {
  await page.goto("/app/#opportunities");
  const card = page.locator(".swipe-surface .opportunity-card");
  const box = (await card.boundingBox())!;
  // A press on the picture, away from every button, without moving.
  await page.mouse.move(box.x + box.width / 2, box.y + 60);
  await page.mouse.down();
  await page.mouse.up();
  await expect(page.getByRole("dialog", { name: "Détail de l’opportunité" })).toBeVisible();
});
