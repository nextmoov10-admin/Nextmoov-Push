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
  await expect(page.locator(".swipe-peek")).toHaveCount(2);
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
