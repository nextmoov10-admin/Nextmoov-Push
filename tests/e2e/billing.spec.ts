import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { test as realClockTest } from "@playwright/test";
import { expect, freeAccount, mockBilling, subscriber, test, openOffersWindow } from "./fixtures";

const wallet = (page: Page) =>
  page.getByRole("button", { name: /^Portefeuille/ });

async function openOffers(page: Page) {
  await openOffersWindow(page);
  await expect(page.locator(".nm-plan")).toHaveCount(3);
}

/** The first contact of a region, opened from the network screen. */
async function openContact(page: Page, region = "Bretagne") {
  await page.goto("/app/#network");
  await page.getByLabel("Région du club").selectOption(region);
  await page.getByRole("button", { name: "Voir le club" }).click();
  await page
    .locator(".connection-card", { hasText: "Entraîneur" })
    .getByRole("button", { name: "Débloquer", exact: true })
    .click();
  await expect(page.locator(".contact-detail")).toBeVisible();
}

async function openOpportunity(page: Page) {
  await page.goto("/app/#opportunities");
  await page
    .locator(".opportunity-card")
    .first()
    .getByRole("button", { name: "Découvrir", exact: true })
    .click();
}

test("Offers show the three subscriptions, no free offer, the French prices and the Moves", async ({
  page,
}) => {
  await page.goto("/app/");
  await openOffers(page);
  const cards = page.locator(".nm-plan");
  // Three subscriptions laid out as on the sales page: the member area has no free offer.
  await expect(cards.nth(0)).toContainText("9,99 €");
  await expect(cards.nth(0)).toContainText("12 contacts");
  await expect(cards.nth(1)).toContainText("14,99 €");
  await expect(cards.nth(1)).toContainText("20 contacts");
  await expect(cards.nth(2)).toContainText("29,99 €");
  await expect(cards.nth(2)).toContainText("45 contacts");
  await expect(cards.nth(0)).toContainText("Sans le Vestiaire");
  await expect(cards.nth(1)).toContainText("Le Vestiaire :");
  await expect(cards.nth(2)).toContainText("Le Vestiaire :");
  await expect(cards).toHaveCount(3);
  await expect(page.getByRole("dialog")).not.toContainText("Gratuit");
  await expect(page.locator(".nm-pack")).toHaveCount(3);
  await expect(page.locator(".nm-pack").nth(1)).toContainText("25 €");
  await expect(page.getByRole("dialog")).not.toContainText("en préparation");
  await expect(page.locator(".nm-plan-current")).toHaveCount(0);
});

test("The current offer is marked for a signed-in player", async ({ page }) => {
  await mockBilling(page, subscriber("medium"));
  await page.goto("/app/");
  await openOffers(page);
  const current = page.locator(".nm-plan.is-current");
  await expect(current).toHaveCount(1);
  await expect(current).toContainText("Medium");
  await expect(current).toContainText("Ton offre");
});

test("A cancelled subscription is no subscription: every offer can be chosen again", async ({ page }) => {
  await mockBilling(page, subscriber("medium", { status: "canceled" }));
  await page.goto("/app/");
  await openOffers(page);
  await expect(page.locator(".nm-plan.is-current")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Gérer mon abonnement" }),
  ).toHaveCount(0);
});

test("A visitor who picks an offer or a pack goes to the login page", async ({
  page,
}) => {
  await page.goto("/app/");
  await openOffers(page);
  await page.getByRole("button", { name: "Choisir Medium" }).click();
  await expect(page).toHaveURL(/\/connexion\/$/);
  await page.goto("/app/");
  await wallet(page).click();
  await expect(
    page.getByRole("button", { name: "Ajouter 50 Moves de démonstration" }),
  ).toBeVisible();
  await page.getByRole("button", { name: /^Acheter 27 Moves/ }).click();
  await expect(page).toHaveURL(/\/connexion\/$/);
});

test("Choosing an offer opens the payment page once, even on a double click", async ({
  page,
}) => {
  const billing = await mockBilling(page, freeAccount);
  await page.goto("/app/");
  await openOffers(page);
  await page.getByRole("button", { name: "Choisir Starter" }).dblclick();
  await expect(page).toHaveURL(/\/stripe-test\/$/);
  expect(billing.checkouts).toEqual([{ product: "starter" }]);
});

test("A checkout answered with the portal opens the portal", async ({
  page,
}) => {
  const billing = await mockBilling(page, freeAccount);
  billing.checkoutReply = { json: { portal: true } };
  await page.goto("/app/");
  await openOffers(page);
  await page.getByRole("button", { name: "Choisir Starter" }).click();
  await expect(page).toHaveURL(/\/stripe-portail\/$/);
});

test("A failed checkout says so without a raw error", async ({ page }) => {
  const billing = await mockBilling(page, freeAccount);
  billing.checkoutReply = {
    status: 503,
    json: { error: "service_unavailable" },
  };
  await page.goto("/app/");
  await openOffers(page);
  await page.getByRole("button", { name: "Choisir Starter" }).click();
  const alert = page.getByRole("dialog").getByRole("alert");
  await expect(alert).toContainText("Paiement indisponible");
  await expect(alert).not.toContainText("service_unavailable");
  await expect(
    page.getByRole("button", { name: "Choisir Starter" }),
  ).toBeEnabled();
});

test("A subscriber manages the offer in the portal and sees the next charge", async ({
  page,
}) => {
  const billing = await mockBilling(page, subscriber("starter"));
  await page.goto("/app/");
  await openOffers(page);
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText(
    "Prochain prélèvement le 23 novembre 2026",
  );
  await dialog.getByRole("button", { name: "Gérer mon abonnement" }).click();
  await expect(page).toHaveURL(/\/stripe-portail\/$/);
  expect(billing.portals).toBe(1);
});

test("A pending cancellation shows the end date instead of the next charge", async ({
  page,
}) => {
  await mockBilling(page, subscriber("starter", { cancelAtPeriodEnd: true }));
  await page.goto("/app/");
  await openOffers(page);
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Fin le 23 novembre 2026");
  await expect(dialog).not.toContainText("Prochain prélèvement");
});

test("past_due invites to change card and keeps the access", async ({
  page,
}) => {
  const billing = await mockBilling(
    page,
    subscriber("medium", { status: "past_due" }),
  );
  await signInGuideRoute(page);
  await page.goto("/app/");
  await expect(page.locator(".billing-notice")).toContainText(
    "Change de carte",
  );
  await openOffers(page);
  const dialog = page.getByRole("dialog");
  await expect(page.locator(".nm-plan.is-current")).toContainText("Medium");
  await dialog.getByRole("button", { name: "Changer de carte" }).click();
  await expect(page).toHaveURL(/\/stripe-portail\/$/);
  expect(billing.portals).toBe(1);
});

async function signInGuideRoute(page: Page) {
  await page.route("**/api/guides/*", (route) =>
    route.fulfill({ json: { paragraphs: ["Texte du guide."] } }),
  );
}

test("A signed-in player sees the real balance and history, without any demo wording", async ({
  page,
}) => {
  await mockBilling(page, freeAccount);
  await page.goto("/app/");
  await expect(wallet(page)).toHaveAccessibleName("Portefeuille : 7 Moves");
  await wallet(page).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.locator(".wallet-hero strong").first()).toHaveText("7");
  await expect(dialog).toContainText("Pack de 10 Moves");
  await expect(dialog).toContainText("Contact · Recruteur");
  await expect(dialog).not.toContainText(/démonstration|démo|fictif/i);
  await expect(
    page.getByRole("button", { name: "Ajouter 50 Moves de démonstration" }),
  ).toHaveCount(0);
  await expect(
    dialog.getByRole("button", { name: /^Acheter 55 Moves/ }),
  ).toBeVisible();
});

test("A pack bought from the wallet posts only its product", async ({
  page,
}) => {
  const billing = await mockBilling(page, freeAccount);
  await page.goto("/app/");
  await wallet(page).click();
  await page.getByRole("button", { name: /^Acheter 10 Moves/ }).click();
  await expect(page).toHaveURL(/\/stripe-test\/$/);
  expect(billing.checkouts).toEqual([{ product: "pack_10" }]);
});

test("No invented balance appears while the account loads or if it fails", async ({
  page,
}) => {
  const billing = await mockBilling(page, freeAccount);
  billing.accountStatus = 503;
  await page.goto("/app/");
  await expect(wallet(page)).toContainText("—");
  await wallet(page).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Solde indisponible");
  billing.accountStatus = 200;
  await dialog.getByRole("button", { name: "Réessayer" }).click();
  await expect(dialog.locator(".wallet-hero strong").first()).toHaveText("7");
});

test("Payment return waits, then shows the updated balance and cleans the URL", async ({
  page,
}) => {
  const billing = await mockBilling(page, freeAccount);
  await page.goto("/app/?paiement=ok#dashboard");
  await expect(page.locator(".billing-notice")).toContainText(
    "Confirmation du paiement",
  );
  await expect(wallet(page)).toHaveAccessibleName("Portefeuille : 7 Moves");
  await expect(page).toHaveURL(/\/#dashboard$/);
  billing.account = { ...freeAccount, balance: 17 };
  await expect(page.locator(".billing-notice")).toContainText(
    "Paiement confirmé",
    { timeout: 6000 },
  );
  await expect(page.locator(".billing-notice")).toContainText("17 Moves");
  await expect(wallet(page)).toHaveAccessibleName("Portefeuille : 17 Moves");
});

test("Payment return stays honest when the confirmation takes more than 20 seconds", async ({
  page,
}) => {
  test.setTimeout(60_000);
  const billing = await mockBilling(page, freeAccount);
  await page.goto("/app/?paiement=ok");
  await expect(page.locator(".billing-notice")).toContainText(
    "Confirmation du paiement",
  );
  await page.waitForTimeout(15_000);
  await expect(page.locator(".billing-notice")).toContainText(
    "Confirmation du paiement",
  );
  await expect(page.locator(".billing-notice")).toContainText(
    "en cours de confirmation",
    { timeout: 9000 },
  );
  await expect(page.locator(".billing-notice")).not.toContainText(
    "Paiement confirmé",
  );
  await expect(wallet(page)).toHaveAccessibleName("Portefeuille : 7 Moves");
  const reads = billing.accountReads;
  expect(reads).toBeLessThanOrEqual(13);
  await page.waitForTimeout(2500);
  expect(billing.accountReads).toBe(reads);
  // A credit landing after the window: the action reads again, and so does focus.
  const notice = page.locator(".billing-notice");
  await notice.getByRole("button", { name: "Actualiser" }).click();
  await expect.poll(() => billing.accountReads).toBe(reads + 1);
  await expect(notice).toContainText("en cours de confirmation");
  billing.account = { ...freeAccount, balance: 17 };
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(notice).toContainText("Paiement confirmé");
  await expect(notice).toContainText("17 Moves");
});

test("Actualiser picks up a credit that lands after the window", async ({
  page,
}) => {
  test.setTimeout(60_000);
  const billing = await mockBilling(page, freeAccount);
  await page.goto("/app/?paiement=ok");
  const notice = page.locator(".billing-notice");
  await expect(notice).toContainText("en cours de confirmation", {
    timeout: 25_000,
  });
  billing.account = { ...freeAccount, balance: 17 };
  await notice.getByRole("button", { name: "Actualiser" }).click();
  await expect(notice).toContainText("Paiement confirmé");
});

test("A hung account read cannot freeze the payment band", async ({ page }) => {
  test.setTimeout(60_000);
  const billing = await mockBilling(page, freeAccount);
  billing.accountHangs = true;
  await page.goto("/app/?paiement=ok");
  await expect(page.locator(".billing-notice")).toContainText(
    "en cours de confirmation",
    { timeout: 35_000 },
  );
  await expect(wallet(page)).toContainText("—");
});

test("A spend during the payment window is not a confirmed payment", async ({
  page,
}) => {
  const billing = await mockBilling(page, { ...freeAccount, balance: 20 });
  billing.spendReply = { result: "ok", balance: 17 };
  await page.goto("/app/?paiement=ok#network");
  const notice = page.locator(".billing-notice");
  await expect(wallet(page)).toHaveAccessibleName("Portefeuille : 20 Moves");
  await page.getByLabel("Région du club").selectOption("Bretagne");
  await page.getByRole("button", { name: "Voir le club" }).click();
  await page
    .locator(".connection-card", { hasText: "Entraîneur" })
    .getByRole("button", { name: "Débloquer", exact: true })
    .click();
  await page
    .locator(".contact-detail")
    .getByRole("button", { name: "Débloquer" })
    .click();
  await page
    .locator(".spend-confirm")
    .getByRole("button", { name: "Débloquer" })
    .click();
  await expect(page.locator(".contact-unlocked")).toBeVisible();
  await page.waitForTimeout(2500);
  await expect(notice).toContainText("Confirmation du paiement");
  // A real credit after that spend still counts, even below the starting balance.
  billing.account = { ...billing.account, balance: 19 };
  await expect(notice).toContainText("Paiement confirmé", { timeout: 6000 });
});

async function signOut(page: Page) {
  await page.getByRole("button", { name: "Mon compte", exact: true }).click();
  await page.getByRole("button", { name: "Se déconnecter" }).click();
  await expect(page.locator(".auth-entry")).toContainText("Connexion");
}

test("Signing out removes the real balance and never brings the band back", async ({
  page,
}) => {
  const billing = await mockBilling(page, freeAccount);
  await page.goto("/app/?paiement=ok");
  const notice = page.locator(".billing-notice");
  await expect(wallet(page)).toHaveAccessibleName("Portefeuille : 7 Moves");
  billing.account = { ...freeAccount, balance: 17 };
  await expect(notice).toContainText("Paiement confirmé", { timeout: 6000 });
  await notice.getByRole("button", { name: "Fermer le message" }).click();
  await signOut(page);
  await expect(wallet(page)).toHaveAccessibleName(
    "Portefeuille : 20 Moves de démonstration",
  );
  await expect(notice).toHaveCount(0);
});

test("Signing out with the confirmation on screen removes it", async ({
  page,
}) => {
  const billing = await mockBilling(page, freeAccount);
  await page.goto("/app/?paiement=ok");
  const notice = page.locator(".billing-notice");
  await expect(wallet(page)).toHaveAccessibleName("Portefeuille : 7 Moves");
  billing.account = { ...freeAccount, balance: 17 };
  await expect(notice).toContainText("Paiement confirmé", { timeout: 6000 });
  await signOut(page);
  await expect(notice).toHaveCount(0);
});

test("A credit that lands before the return still counts as a success", async ({
  page,
}) => {
  const billing = await mockBilling(page, freeAccount);
  await page.goto("/app/");
  await expect(wallet(page)).toHaveAccessibleName("Portefeuille : 7 Moves");
  billing.checkoutReply = { json: { url: "/?paiement=ok" } };
  const reads = billing.accountReads;
  await wallet(page).click();
  // The wallet reads the account again when it opens: let that read finish on the old
  // balance, or it becomes the reference the payment is compared to.
  await expect.poll(() => billing.accountReads).toBeGreaterThan(reads);
  await expect(page.getByRole("button", { name: /^Acheter 10 Moves/ })).toBeVisible();
  await page.waitForTimeout(300);
  // The webhook wins the race: the balance has already moved on return.
  billing.account = { ...freeAccount, balance: 17 };
  await page.getByRole("button", { name: /^Acheter 10 Moves/ }).click();
  await expect(page.locator(".billing-notice")).toContainText(
    "Paiement confirmé",
  );
});

test("The local wallet stays hidden while the session is unknown", async ({
  page,
}) => {
  await mockBilling(page, freeAccount, { expired: true });
  let release: () => void = () => {};
  const gate = new Promise<void>((r) => (release = r));
  await page.route("**/auth/v1/token*", async (route) => {
    await gate;
    await route.fallback();
  });
  await page.goto("/app/");
  await expect(wallet(page)).toContainText("—");
  await wallet(page).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.locator(".wallet-hero strong").first()).toHaveText("—");
  await expect(dialog).not.toContainText("démonstration");
  await expect(
    dialog.getByRole("button", { name: /^Acheter 10 Moves/ }),
  ).toBeDisabled();
  await page.keyboard.press("Escape");
  await openOffersWindow(page);
  await expect(page.locator(".nm-plan")).toHaveCount(3);
  await expect(
    page.getByRole("dialog").getByRole("button", { name: /^Acheter 10 Moves/ }),
  ).toBeDisabled();
  await expect(
    page.getByRole("dialog").getByRole("link", { name: "Créer mon compte" }),
  ).toHaveCount(0);
  release();
  await expect(page.locator(".nm-plan.is-current")).toHaveCount(0);
  // Still in the app, not sent to the login page. On a phone the offers open from the profile.
  await expect(page).toHaveURL(/127\.0\.0\.1:3100\/app\/(#profile)?$/);
});

realClockTest(
  "A failed token refresh keeps the login and shows an unavailable balance",
  async ({ page }) => {
    realClockTest.setTimeout(90_000);
    await mockBilling(page, freeAccount, { expired: true });
    await page.route("**/auth/v1/token*", (route) => route.abort("failed"));
    await page.goto("/app/");
    await wallet(page).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("Solde indisponible", {
      timeout: 60_000,
    });
    await expect(dialog).not.toContainText("démonstration");
    await expect(page).not.toHaveURL(/connexion/);
    const kept = await page.evaluate(() =>
      localStorage.getItem("sb-iqxgpzbeycamdhizapcg-auth-token"),
    );
    expect(JSON.parse(kept!).refresh_token).toBe("test-refresh-token");
  },
);

test("A cancelled payment shows a short neutral message", async ({ page }) => {
  await mockBilling(page, freeAccount);
  await page.goto("/app/?paiement=annule#dashboard");
  await expect(page.locator(".billing-notice")).toContainText(
    "Paiement annulé",
  );
  await expect(page).toHaveURL(/\/#dashboard$/);
  await page.getByRole("button", { name: "Fermer le message" }).click();
  await expect(page.locator(".billing-notice")).toHaveCount(0);
});

test("A visitor back from payment gets no fake balance", async ({ page }) => {
  await page.goto("/app/?paiement=ok");
  const notice = page.locator(".billing-notice");
  await expect(notice).toContainText("Connecte-toi");
  await expect(notice.getByRole("link")).toHaveAttribute("href", "/connexion/");
  await expect(page).not.toHaveURL(/paiement/);
});

test("An expired session during a purchase goes to the login page and stays there", async ({
  page,
}) => {
  const billing = await mockBilling(page, freeAccount);
  billing.checkoutReply = { status: 401, json: { error: "unauthorized" } };
  // The revocation call may fail too: the local session must still be gone.
  await page.route("**/auth/v1/logout*", (route) =>
    route.fulfill({ status: 500, json: {} }),
  );
  await page.goto("/app/");
  await openOffers(page);
  await page.getByRole("button", { name: "Choisir Starter" }).click();
  await expect(page).toHaveURL(/\/connexion\/$/);
  await page.waitForTimeout(800);
  await expect(page).toHaveURL(/\/connexion\/$/);
  await expect(page.getByLabel("Adresse e-mail")).toBeVisible();
});

test("An expired session on the account read goes to the login page", async ({
  page,
}) => {
  const billing = await mockBilling(page, freeAccount);
  billing.accountStatus = 401;
  await page.goto("/app/");
  await expect(page).toHaveURL(/\/connexion\/$/);
});

test("An expired session on a spend goes to the login page", async ({
  page,
}) => {
  const billing = await mockBilling(page, freeAccount);
  billing.spendReply = { status: 401 };
  await openContact(page);
  await page
    .locator(".contact-detail")
    .getByRole("button", { name: "Débloquer" })
    .click();
  await page
    .getByRole("dialog")
    .locator(".spend-confirm")
    .getByRole("button", { name: "Débloquer" })
    .click();
  await expect(page).toHaveURL(/\/connexion\/$/);
});

test("An expired session on a guide goes to the login page", async ({
  page,
}) => {
  await mockBilling(page, subscriber("medium"));
  await page.route("**/api/guides/*", (route) =>
    route.fulfill({ status: 401, json: { error: "unauthorized" } }),
  );
  await page.goto("/app/#guides");
  await page.locator(".guide-card").first().click();
  await expect(page).toHaveURL(/\/connexion\/$/);
});

test("A double click on Débloquer sends one request and reveals the contact", async ({
  page,
}) => {
  const billing = await mockBilling(page, freeAccount);
  billing.spendReply = { result: "ok", balance: 5 };
  await openContact(page);
  await expect(page.locator(".contact-detail")).toContainText(
    "Solde : 7 Moves",
  );
  await page
    .locator(".contact-detail")
    .getByRole("button", { name: "Débloquer" })
    .click();
  const confirm = page.locator(".spend-confirm");
  await expect(confirm).toContainText("7");
  await expect(confirm).not.toContainText(/démonstration|démo/i);
  await confirm.getByRole("button", { name: "Débloquer" }).dblclick();
  await expect(page.locator(".contact-unlocked")).toBeVisible();
  await expect(page.getByRole("dialog")).toContainText("Contact débloqué");
  expect(billing.spends).toHaveLength(1);
  expect(billing.spends[0]).toMatchObject({ type: "contact" });
  // A first message comes with the contact: SMS and e-mail wording, and the way to the Vestiaire.
  const tip = page.locator(".message-tip");
  await expect(tip.getByRole("heading", { name: "Ton premier message, prêt à envoyer" })).toBeVisible();
  await expect(tip.locator("textarea")).toHaveValue(/Merci pour votre temps et bonne journée\./);
  await expect(tip.getByRole("link", { name: "Ouvrir dans mes SMS" })).toHaveAttribute("href", /^sms:0100000000\?&body=/);
  await tip.getByRole("button", { name: "E-mail", exact: true }).click();
  await expect(tip.locator("textarea")).toHaveValue(/Sportivement,/);
  await expect(tip.getByRole("link", { name: "Ouvrir dans mes e-mails" })).toHaveAttribute("href", /^mailto:secretariat@example\.com\?subject=/);
  await expect(tip.getByRole("button", { name: /Envie de plus d’astuces/ })).toBeVisible();
  await page.getByRole("button", { name: "Fermer", exact: true }).click();
  await expect(wallet(page)).toHaveAccessibleName(/Portefeuille : \d+ Moves/);
});

test("The window cannot be closed while a spend is running", async ({
  page,
}) => {
  const billing = await mockBilling(page, freeAccount);
  billing.spendReply = { result: "ok", balance: 4 };
  let release: () => void = () => {};
  billing.spendGate = new Promise<void>((r) => (release = r));
  await openContact(page);
  await page
    .locator(".contact-detail")
    .getByRole("button", { name: "Débloquer" })
    .click();
  const confirm = page.locator(".spend-confirm");
  await confirm.getByRole("button", { name: "Débloquer" }).click();
  await expect(
    confirm.getByRole("button", { name: "Un instant…" }),
  ).toBeDisabled();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await expect(confirm).toBeVisible();
  await expect(page.locator("dialog[open]")).toHaveCount(1);
  await expect(
    page
      .getByRole("dialog")
      .getByRole("button", { name: "Fermer", exact: true }),
  ).toBeDisabled();
  release();
  await expect(page.locator(".contact-unlocked")).toBeVisible();
  await page.getByRole("button", { name: "Fermer", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("A duplicate reply shows what is already owned, without new XP", async ({
  page,
}) => {
  const billing = await mockBilling(page, freeAccount);
  billing.spendReply = { result: "duplicate", balance: 7 };
  await openContact(page);
  await page
    .locator(".contact-detail")
    .getByRole("button", { name: "Débloquer" })
    .click();
  await page
    .locator(".spend-confirm")
    .getByRole("button", { name: "Débloquer" })
    .click();
  await expect(page.locator(".contact-unlocked")).toBeVisible();
  await expect(page.locator(".toast")).toHaveCount(0);
  const saved = await page.evaluate(() =>
    localStorage.getItem("nextmove.prototype.v1"),
  );
  expect(JSON.parse(saved!).career.xp).toBe(0);
});

test("A lost spend answer reads the account again", async ({ page }) => {
  const billing = await mockBilling(page, freeAccount);
  billing.spendReply = { status: 503 };
  await openContact(page);
  await page
    .locator(".contact-detail")
    .getByRole("button", { name: "Débloquer" })
    .click();
  const reads = billing.accountReads;
  await page
    .locator(".spend-confirm")
    .getByRole("button", { name: "Débloquer" })
    .click();
  const alert = page.locator(".spend-confirm").getByRole("alert");
  await expect(alert).toBeVisible();
  await expect(alert).not.toContainText("Aucun Move");
  await expect.poll(() => billing.accountReads).toBeGreaterThan(reads);
});

test("Local demo purchases never show for a signed-in player", async ({
  page,
}) => {
  await page.goto("/app/#opportunities");
  await page
    .locator(".opportunity-card")
    .first()
    .getByRole("button", { name: "Découvrir", exact: true })
    .click();
  await page.getByRole("button", { name: "Tester la candidature" }).click();
  await expect(
    page.getByRole("button", { name: "Voir ma démarche" }),
  ).toBeVisible();
  await mockBilling(page, freeAccount);
  await page.evaluate(() => sessionStorage.removeItem("test.session-seeded"));
  await page.goto("/app/#journey");
  await page.reload();
  await expect(wallet(page)).toHaveAccessibleName("Portefeuille : 7 Moves");
  await expect(page.locator(".activity-row")).toHaveCount(0);
  await expect(page.locator(".journey-summary")).toContainText("0");
});

test("A failed read puts no lock on a paying player's guides", async ({
  page,
}) => {
  const billing = await mockBilling(page, subscriber("medium"));
  billing.accountStatus = 503;
  await signInGuideRoute(page);
  await page.goto("/app/#guides");
  await expect(wallet(page)).toContainText("—");
  await page.locator(".guide-card").first().click();
  await expect(page.getByRole("dialog")).toContainText("Texte du guide.");
  await page.keyboard.press("Escape");
  await expect(page.locator(".guide-locked")).toHaveCount(0);
});

test("A signed-in player sees no demo wording on a contact", async ({
  page,
}) => {
  await mockBilling(page, freeAccount);
  await openContact(page);
  const dialog = page.getByRole("dialog");
  await expect(dialog.locator(".contact-simulation")).toHaveCount(0);
  await expect(dialog).not.toContainText(/solde démo|paiement réel/i);
  await expect(dialog).not.toContainText("Tester le déblocage");
});

test("Purchases from the server drive the journey and the unlocked contact", async ({
  page,
}) => {
  await mockBilling(page, {
    ...freeAccount,
    purchases: [
      { item_type: "application", item_id: "opp-1" },
      { item_type: "contact", item_id: "contact-1" },
    ],
  });
  await page.goto("/app/#journey");
  await expect(
    page.locator(".activity-row").filter({ hasText: "Essai en club" }),
  ).toContainText("FC Horizon");
  await expect(page.locator(".journey-summary")).not.toContainText("démo");
  await expect(page.locator("#main-content")).not.toContainText("· démo");
  await page.getByRole("button", { name: "À contacter", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Contacté", exact: true }),
  ).toBeVisible();
});

test("Applying goes through the server, with one confirmation", async ({
  page,
}) => {
  const billing = await mockBilling(page, { ...freeAccount, balance: 20 });
  billing.spendReply = { result: "ok", balance: 16 };
  await openOpportunity(page);
  const dialog = page.getByRole("dialog");
  await expect(dialog).not.toContainText("Tester la candidature");
  await expect(dialog).not.toContainText("Solde démo");
  await dialog.getByRole("button", { name: "Candidater" }).click();
  const confirm = page.locator(".spend-confirm");
  await expect(confirm).toContainText("4");
  await expect(confirm).toContainText("non remboursés");
  await confirm.getByRole("button", { name: "Candidater" }).click();
  await expect(
    dialog.getByRole("button", { name: "Voir ma démarche" }),
  ).toBeVisible();
  expect(billing.spends).toEqual([{ type: "application", id: "opp-1" }]);
});

test("The deck's buy action opens the purchase and spends nothing by itself", async ({
  page,
}) => {
  const billing = await mockBilling(page, { ...freeAccount, balance: 20 });
  await page.goto("/app/#opportunities");
  await page.locator(".swipe-choice.keep").click();
  const confirm = page.getByRole("dialog");
  await expect(confirm.locator(".spend-confirm")).toBeVisible();
  await expect(confirm).toContainText("FC Horizon");
  expect(billing.spends).toEqual([]);
  await confirm.getByRole("button", { name: "Annuler" }).click();
  await expect(page.locator(".opportunity-card")).toContainText("FC Horizon");
  expect(billing.spends).toEqual([]);
});

test("Cancelling the confirmation sends nothing", async ({ page }) => {
  const billing = await mockBilling(page, { ...freeAccount, balance: 20 });
  await openOpportunity(page);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Candidater" })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Annuler" })
    .click();
  await expect(
    page.getByRole("dialog").getByRole("button", { name: "Candidater" }),
  ).toBeVisible();
  expect(billing.spends).toEqual([]);
});

test("insufficient opens the wallet with the new balance", async ({ page }) => {
  const billing = await mockBilling(page, { ...freeAccount, balance: 20 });
  billing.spendReply = { result: "insufficient", balance: 1 };
  await openOpportunity(page);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Candidater" })
    .click();
  await page
    .locator(".spend-confirm")
    .getByRole("button", { name: "Candidater" })
    .click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.locator(".wallet-hero strong").first()).toHaveText("1");
  await expect(dialog).toContainText("Il te manque 3 Moves");
  await expect(page.locator(".nm-pack")).toHaveCount(3);
});

test("closed updates the opportunity without any debit", async ({ page }) => {
  const billing = await mockBilling(page, { ...freeAccount, balance: 20 });
  billing.spendReply = { result: "closed", balance: 20 };
  await openOpportunity(page);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Candidater" })
    .click();
  await page
    .locator(".spend-confirm")
    .getByRole("button", { name: "Candidater" })
    .click();
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByRole("button", { name: "Candidatures closes" }),
  ).toBeDisabled();
  await expect(dialog.locator(".opportunity-deadline")).toContainText(
    "Candidatures closes",
  );
  await page.getByRole("button", { name: "Fermer", exact: true }).click();
  await expect(
    page.locator(".opportunity-card").filter({ hasText: "FC Horizon" }),
  ).toHaveCount(0);
  await expect(wallet(page)).toHaveAccessibleName("Portefeuille : 20 Moves");
});

test("A server failure on a spend keeps the confirmation and allows a retry", async ({
  page,
}) => {
  const billing = await mockBilling(page, freeAccount);
  billing.spendReply = { status: 503 };
  await openContact(page);
  await page
    .locator(".contact-detail")
    .getByRole("button", { name: "Débloquer" })
    .click();
  const confirm = page.locator(".spend-confirm");
  await confirm.getByRole("button", { name: "Débloquer" }).click();
  await expect(confirm.getByRole("alert")).toContainText("Réessaie");
  billing.spendReply = { result: "ok", balance: 5 };
  await confirm.getByRole("button", { name: "Débloquer" }).click();
  await expect(page.locator(".contact-unlocked")).toBeVisible();
  expect(billing.spends).toHaveLength(2);
});

test("Vestiaire: Starter sees the invitation, Medium reads the guide", async ({
  page,
}) => {
  await mockBilling(page, subscriber("starter"));
  await page.route("**/api/guides/*", (route) =>
    route.fulfill({ status: 403, json: { error: "forbidden" } }),
  );
  await page.goto("/app/#guides");
  await expect(page.locator(".guide-locked").first()).toBeVisible();
  await page.locator(".guide-card").first().click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Medium et Premium");
  await dialog.getByRole("button", { name: "Voir les offres" }).click();
  await expect(page.locator(".nm-plan")).toHaveCount(3);
});

test("Vestiaire: Medium reads the guide", async ({ page }) => {
  await mockBilling(page, subscriber("medium"));
  await signInGuideRoute(page);
  await page.goto("/app/#guides");
  await expect(page.locator(".guide-card").first()).toBeVisible();
  await expect(page.locator(".guide-locked")).toHaveCount(0);
  await page.locator(".guide-card").first().click();
  await expect(page.getByRole("dialog")).toContainText("Texte du guide.");
});

const AUTH_KEY = "sb-iqxgpzbeycamdhizapcg-auth-token";

/** What another tab's Supabase client sends: the app's real auth listeners receive it. */
async function authEvent(
  page: Page,
  event: string,
  session: { access_token: string; userId?: string } | null,
) {
  await page.evaluate(
    ([key, event, session]) => {
      const kept = JSON.parse(localStorage.getItem(key as string) ?? "null");
      const next = session as { access_token: string; userId?: string } | null;
      const channel = new BroadcastChannel(key as string);
      channel.postMessage({
        event,
        session: next && {
          ...kept,
          access_token: next.access_token,
          user: { ...kept.user, id: next.userId ?? kept.user.id },
        },
      });
      channel.close();
    },
    [AUTH_KEY, event, session] as const,
  );
  // A refetch, when one is due, has started by then.
  await page.waitForTimeout(400);
}

/** Answers guide reads and records the bearer token of each. */
async function recordGuideReads(page: Page, reply = () => 200) {
  const tokens: (string | undefined)[] = [];
  await page.route("**/api/guides/*", (route) => {
    tokens.push(
      route.request().headers().authorization?.replace("Bearer ", ""),
    );
    const status = reply();
    return status === 200
      ? route.fulfill({ json: { paragraphs: ["Texte du guide."] } })
      : route.fulfill({ status, json: { error: "mock" } });
  });
  return tokens;
}

test("A token refresh leaves the guide being read on screen", async ({
  page,
}) => {
  await mockBilling(page, subscriber("medium"));
  const tokens = await recordGuideReads(page);
  await page.goto("/app/#guides");
  await page.locator(".guide-card").first().click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Texte du guide.");
  expect(tokens).toHaveLength(1);
  await dialog.evaluate((node) => {
    new MutationObserver(() => {
      if (node.textContent?.includes("Chargement"))
        node.setAttribute("data-reloaded", "yes");
    }).observe(node, { childList: true, subtree: true, characterData: true });
  });

  await authEvent(page, "TOKEN_REFRESHED", { access_token: "refreshed-token" });
  await authEvent(page, "SIGNED_IN", { access_token: "focus-token" });

  await expect(dialog).toContainText("Texte du guide.");
  await expect(dialog).not.toHaveAttribute("data-reloaded", "yes");
  expect(tokens).toHaveLength(1);
});

test("A retry after a token refresh uses the new token", async ({ page }) => {
  await mockBilling(page, subscriber("medium"));
  let status = 500;
  const tokens = await recordGuideReads(page, () => status);
  await page.goto("/app/#guides");
  await page.locator(".guide-card").first().click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("n’a pas pu être chargé");

  await authEvent(page, "TOKEN_REFRESHED", { access_token: "refreshed-token" });
  expect(tokens).toHaveLength(1);

  status = 200;
  await dialog.getByRole("button", { name: "Réessayer" }).click();
  await expect(dialog).toContainText("Texte du guide.");
  expect(tokens[1]).toBe("refreshed-token");
});

test("The guide follows sign-out and a change of player", async ({ page }) => {
  await mockBilling(page, subscriber("medium"));
  const tokens = await recordGuideReads(page);
  await page.goto("/app/#guides");
  await page.locator(".guide-card").first().click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Texte du guide.");

  await authEvent(page, "SIGNED_IN", {
    access_token: "other-player-token",
    userId: "33333333-3333-4333-8333-333333333333",
  });
  await expect.poll(() => tokens.at(-1)).toBe("other-player-token");
  expect(tokens).toHaveLength(2);

  const kept = await page.evaluate((key) => {
    const value = localStorage.getItem(key);
    localStorage.removeItem(key);
    return value;
  }, AUTH_KEY);
  await authEvent(page, "SIGNED_OUT", null);
  await expect(dialog.locator(".guide-lock")).toBeVisible();
  await expect(dialog).not.toContainText("Texte du guide.");
  expect(tokens).toHaveLength(2);

  await page.evaluate(([key, value]) => localStorage.setItem(key, value), [
    AUTH_KEY,
    kept!,
  ] as const);
  await authEvent(page, "SIGNED_IN", { access_token: "back-token" });
  await expect(dialog).toContainText("Texte du guide.");
  expect(tokens.at(-1)).toBe("back-token");
  expect(tokens).toHaveLength(3);
});

test("The account access page no longer announces future offers", async ({
  page,
}) => {
  await page.goto("/connexion/");
  await expect(page.getByLabel("Adresse e-mail")).toBeVisible();
  await expect(page.locator("body")).not.toContainText(/formules à venir/i);
  await expect(page.locator("body")).not.toContainText("Aucun prélèvement");
});

test("New windows pass axe and never overflow, from 320 to 1440 px", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const billing = await mockBilling(
    page,
    subscriber("medium", { balance: 1234, status: "past_due" }),
  );
  await page.goto("/app/");
  const check = async (name: string) => {
    const scan = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    expect(
      scan.violations.map((v) => ({
        id: v.id,
        nodes: v.nodes.map((n) => n.target),
      })),
      name,
    ).toEqual([]);
    for (const width of [320, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      const overflow = await page.evaluate(() => {
        const dialog = document.querySelector("dialog");
        return Math.max(
          document.documentElement.scrollWidth - innerWidth,
          dialog ? dialog.scrollWidth - dialog.clientWidth : 0,
        );
      });
      expect(overflow, `${name} at ${width}`).toBeLessThanOrEqual(1);
    }
    await page.setViewportSize({ width: 390, height: 844 });
  };
  await check("home with notice");
  await openOffers(page);
  await check("offers");
  await page.keyboard.press("Escape");
  await wallet(page).click();
  await expect(page.locator(".wallet-hero")).toBeVisible();
  await check("wallet");
  await page.keyboard.press("Escape");
  billing.account = { ...freeAccount, balance: 20 };
  await openContact(page);
  await page
    .locator(".contact-detail")
    .getByRole("button", { name: "Débloquer" })
    .click();
  await expect(page.locator(".spend-confirm")).toBeVisible();
  await check("spend confirmation");
});

test("Visitor windows pass axe too", async ({ page }) => {
  await page.goto("/app/");
  await openOffers(page);
  const scan = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(scan.violations.map((v) => v.id)).toEqual([]);
  await page.keyboard.press("Escape");
  await wallet(page).click();
  const walletScan = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(walletScan.violations.map((v) => v.id)).toEqual([]);
});
