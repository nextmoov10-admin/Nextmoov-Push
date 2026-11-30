import { expect, test } from "@playwright/test";

test("A visitor goes from the clubs to a locked contact, then to the account, without signing in", async ({ page }) => {
  await page.goto("/decouvrir/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/\d+ clubs?/);
  await expect(page.getByText("Étape 1 sur 5")).toBeVisible();

  // The search narrows the list, and says so when nothing is left.
  const search = page.getByRole("searchbox");
  await search.fill("zzzz-aucun-club");
  await expect(page.getByText(/Aucun club ne correspond/)).toBeVisible();
  await search.fill("");

  const first = page.locator(".pw-grid button").first();
  const name = (await first.locator("strong").innerText()).trim();
  await first.click();
  await expect(page).toHaveURL(/club=/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
  await expect(page.getByText("Étape 2 sur 5")).toBeVisible();

  await page.locator(".pw-list button").first().click();
  await expect(page).toHaveURL(/contact=/);
  await expect(page.getByText("Étape 3 sur 5")).toBeVisible();
  // Nothing of the coordinates is in the page: only masks.
  const card = page.locator(".pw-card");
  await expect(card).toContainText("••");
  expect(await card.innerText()).not.toMatch(/\d{2} \d{2} \d{2}|[\w.-]+@[\w-]+\.\w{2,}/);

  await card.getByRole("button").click();
  await expect(page.getByText("Question 1 sur 3")).toBeVisible();
  for (const answer of ["Milieu", "Régional", "Le plus haut possible"])
    await page.getByRole("button", { name: answer }).click();
  // The last answer opens the offer: a subscription, or a link for the parents. No account form.
  await expect(page.getByText("Étape 5 sur 5")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Plus qu’une étape.");
  await expect(page.getByRole("radio")).toHaveCount(3);
  await expect(page.getByRole("button", { name: /^Payer \d+,\d+ € par mois/ })).toBeVisible();
  await expect(page.getByLabel(/mot de passe/i)).toHaveCount(0);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("nextmove.path.intent") ?? "null"));
  expect(saved).toMatchObject({ position: "Milieu", level: "Régional", goal: "Le plus haut possible" });

  // The browser's back button steps back through the path, and nobody answers twice.
  await page.goBack();
  await expect(page.getByText("Étape 4 sur 5")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("C’est noté.");
  await page.goForward();
  await expect(page.getByText("Étape 5 sur 5")).toBeVisible();

  // The form says what is wrong before anything is sent.
  let calls = 0;
  await page.route("**/api/path/checkout/", async (route) => {
    calls++;
    const body = route.request().postDataJSON();
    expect(body).toMatchObject({ plan: "starter", payer: "parent", firstName: "Kaïs", email: "kais@example.com" });
    await route.fulfill({ json: { url: "https://checkout.stripe.com/c/pay/cs_test_x", parent: "https://nextmoov.fr/parent/?s=cs_test_abcdefghijklmnopqrstuvwxyz" } });
  });
  await page.getByRole("button", { name: "Demander à mes parents" }).click();
  await expect(page.locator(".pw-error")).toContainText("adresse e-mail");
  await page.getByLabel("Ton e-mail").fill("kais@example.com");
  await page.getByRole("button", { name: "Demander à mes parents" }).click();
  await expect(page.locator(".pw-error")).toContainText("prénom");
  expect(calls).toBe(0);
  await page.getByLabel("Ton prénom").fill("Kaïs");
  await page.getByRole("radio").first().check();
  await page.getByRole("button", { name: "Demander à mes parents" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Envoie ce lien à tes parents.");
  await expect(page.locator(".pw-message")).toContainText("Kaïs veut contacter");
  await expect(page.getByRole("link", { name: "Envoyer par WhatsApp" })).toHaveAttribute("href", /^https:\/\/wa\.me\/\?text=.*parent/);
});

test("A parent sees who asks, the monthly price and one button; a dead link says so", async ({ page }) => {
  await page.route("**/api/path/order/**", (route) =>
    route.fulfill({
      json: {
        plan: "starter", firstName: "Kaïs", payer: "parent", role: "Responsable formation", state: "open",
        club: { id: "c", name: "Club Test", logo: null, initials: "CT" },
        priceCents: 999, moves: 12, url: "https://checkout.stripe.com/c/pay/cs_test_x",
      },
    }),
  );
  await page.goto("/parent/?s=cs_test_abcdefghijklmnopqrstuvwxyz");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Kaïs veut contacter Club Test.");
  await expect(page.getByText("prélevé chaque mois")).toBeVisible();
  await expect(page.getByRole("link", { name: /Payer 9,99 € par mois/ })).toHaveAttribute("href", /checkout\.stripe\.com/);
  await page.unroute("**/api/path/order/**");
  await page.route("**/api/path/order/**", (route) => route.fulfill({ status: 404, json: { error: "not_found" } }));
  await page.goto("/parent/?s=nimporte");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ce lien n’est plus valable.");
  await page.goto("/bienvenue/?s=nimporte");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ce lien n’est plus valable.");
});

test("The path fits every screen", async ({ page }) => {
  for (const width of [320, 390, 820, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/decouvrir/");
    await page.locator(".pw-grid button").first().click();
    await page.locator(".pw-list button").first().click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
});
