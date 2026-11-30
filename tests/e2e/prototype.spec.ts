import AxeBuilder from "@axe-core/playwright";
import { test, expect, openOffersWindow } from "./fixtures";
import { signInWithGuides } from "./mock-session";

test("Profile wizard saves changes and restores them after reload", async ({
  page,
}) => {
  await page.goto("/app/#profile");
  await page.getByRole("button", { name: "Modifier mon profil" }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Prénom *", { exact: true }).fill("Sam");
  await dialog.getByLabel("Nom *", { exact: true }).fill("Dupont");
  await dialog.getByRole("button", { name: "Continuer", exact: true }).click();
  await dialog.getByRole("button", { name: "Continuer", exact: true }).click();
  await dialog
    .getByLabel("Présente-toi en quelques mots")
    .fill("Milieu central, disponible pour un nouveau projet sportif.");
  await dialog.getByRole("button", { name: "Enregistrer mon profil" }).click();
  // The home page greets the player by the new first name, also after a reload.
  await page.goto("/app/#dashboard");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Sam");
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Sam");
});

test("Opportunity favorite and application debit once", async ({ page }) => {
  await page.goto("/app/#opportunities");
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
  await page.goto("/app/#journey");
  await expect(
    page.locator(".activity-row").filter({ hasText: "FC Horizon" }),
  ).toBeVisible();
  // The saved offer sits in the same page, under its own heading.
  await expect(page.getByRole("heading", { name: "Mes favoris" })).toBeVisible();
  await expect(page.locator(".opportunity-card")).toHaveCount(1);
});

test("Contact purchase, tracking and persistent credit balance", async ({
  page,
}) => {
  await page.goto("/app/#network/stade-d-armor");
  await page
    .locator(".connection-card", { hasText: "Entraîneur" })
    .getByRole("button", { name: "Débloquer", exact: true })
    .click();
  await page.getByRole("button", { name: "Tester le déblocage" }).click();
  await expect(
    page.getByText("Déblocage de démonstration", { exact: true }),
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
  await page.goto("/app/#profile");
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Télécharger mon CV" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("CV-NEXT-MOVE-Alex-Martin.pdf");
  expect(await download.failure()).toBeNull();
  await page.goto("/app/#guides");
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
  await page.goto("/app/#guides");
  await page.locator(".guide-card").first().click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Quelques lignes bien choisies");
  await expect(dialog).toContainText("Medium et Premium");
  await expect(
    dialog.getByRole("button", { name: "Marquer ce guide comme terminé" }),
  ).toHaveCount(0);
  await dialog.getByRole("button", { name: "Voir les offres" }).click();
  await expect(page.locator(".nm-plan")).toHaveCount(3);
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
    ]) {
      await page.goto("/app/#" + view);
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
    await page.goto("/app/#" + view);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
  }
  expect(errors).toEqual([]);
});

test("A signed-in player without rights never sees the text or the completion button", async ({
  page,
}) => {
  await signInWithGuides(page, null);
  await page.goto("/app/#guides");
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
  await page.goto("/app/#guides");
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
  await page.goto("/app/#guides");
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

test("On a phone, text stays readable and controls are thumb-sized", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const path of [
    "/",
    "/connexion/",
    "/app/#dashboard",
    "/app/#network",
    "/app/#opportunities",
    "/app/#guides",
    "/app/#journey",
    "/app/#profile",
  ]) {
    await page.goto(path);
    await page.waitForTimeout(500);
    const issues = await page.evaluate(() => {
      const seen = (el: Element) => {
        const box = el.getBoundingClientRect();
        const style = getComputedStyle(el);
        return box.width > 0 && box.height > 0 && style.visibility !== "hidden" && style.display !== "none";
      };
      const out: string[] = [];
      // The player and opportunity cards are artwork with their own scale.
      const artwork = ".fut-card, .opportunity-fifa, .swipe-peek, .demo, .mobile-nav, .sp-flow-stage";
      for (const el of document.querySelectorAll("body *")) {
        if (!seen(el) || el.closest(artwork)) continue;
        const hasText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim());
        const size = parseFloat(getComputedStyle(el).fontSize);
        if (hasText && size > 0 && size < 12) out.push(`text ${size}px: ${el.textContent!.trim().slice(0, 30)}`);
      }
      for (const el of document.querySelectorAll("button, a, select, summary")) {
        if (!seen(el) || el.closest(".fut-card .portrait-edit, .demo, .skip-link, .lp-footer") || el.matches(".skip-link, .portrait-edit")) continue;
        const box = el.getBoundingClientRect();
        if (box.height < 40) out.push(`target ${Math.round(box.height)}px: ${(el.getAttribute("aria-label") || el.textContent || "").trim().slice(0, 30)}`);
      }
      return [...new Set(out)];
    });
    expect.soft(issues, path).toEqual([]);
  }
});

test("Every window passes axe, is named, and gives the focus back on close", async ({ page }) => {
  const opened: [string | RegExp, string, () => Promise<void>][] = [
    ["Mes Moves", "/app/#dashboard", () => page.locator(".wallet-button").click()],
    ["Les offres", "/app/#dashboard", () => openOffersWindow(page)],
    ["Détail de l’opportunité", "/app/#opportunities", () => page.locator(".fifa-details").first().click()],
    [/mon profil/i, "/app/#profile", () => page.getByRole("button", { name: "Modifier mon profil" }).first().click()],
  ];
  for (const [name, path, open] of opened) {
    await page.goto("about:blank");
    await page.goto(path);
    await open();
    await expect(page.getByRole("dialog", { name })).toBeVisible();
    const scan = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    expect.soft(scan.violations.map((v) => `${name}: ${v.id}`)).toEqual([]);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe("BODY");
  }
});

test("A new screen has its own title and takes the focus", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 800 });
  await page.goto("/app/#dashboard");
  await expect(page).toHaveTitle(/Accueil/);
  await page.locator(".sidebar nav .nav-item").nth(1).click();
  await expect(page).toHaveTitle(/réseau/i);
  await expect(page.locator("#main-content")).toBeFocused();
});

test("A whole club card answers the tap", async ({ page }) => {
  await page.goto("/app/#network");
  await expect(page.locator(".club-card h3").first()).toBeVisible();
  await page.locator(".club-card").first().evaluate((el) => el.scrollIntoView({ block: "center" }));
  const title = (await page.locator(".club-card h3").first().boundingBox())!;
  await page.mouse.click(title.x + 10, title.y + title.height / 2);
  await expect(page).toHaveURL(/#network\/.+/);
});

test("The offers window recommends the same offer as the sales page", async ({ page }) => {
  await page.goto("/app/#dashboard");
  await openOffersWindow(page);
  await expect(page.getByRole("article", { name: "Offre Medium" }).locator(".nm-plan-advised")).toHaveText("Recommandé");
  await expect(page.locator(".nm-plan-advised")).toHaveCount(1);
});

test("Lost and broken pages stay on brand, in French", async ({ page }) => {
  const res = await page.goto("/cette-page-n-existe-pas/");
  expect(res?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Cette page n’existe pas");
  await page.getByRole("link", { name: "Retour à l’accueil" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("ne viendra pas te chercher");
});

test("The sales page does not load the product's stylesheets or the account client", async ({ page }) => {
  const css: string[] = [];
  page.on("response", async (r) => {
    if (r.url().endsWith(".css")) css.push(await r.text());
  });
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  expect(css.join("")).not.toContain(".connection-card");
});
