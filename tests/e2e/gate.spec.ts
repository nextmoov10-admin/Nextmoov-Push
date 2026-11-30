import { expect, freeAccount, mockBilling, subscriber, test } from "./fixtures";

// The fictional build keeps opportunities open for the other tests; this flag asks for the lock.
test("Opportunities stay closed until the profile is complete", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("nextmove.verrou", "1"));
  await page.goto("/app/#dashboard");
  await expect(page.locator(".home-progress")).toContainText("Complète ton profil pour ouvrir les opportunités");
  await page.goto("/app/#opportunities");
  await expect(
    page.getByRole("heading", { name: "Complète ton profil pour ouvrir les opportunités." }),
  ).toBeVisible();
  // The page shows through, blurred, but nothing in it can be reached.
  const back = page.locator(".opp-locked-back");
  await expect(back).toHaveAttribute("inert", "");
  await expect(back).toHaveAttribute("aria-hidden", "true");
  await expect(page.locator(".opportunity-fifa, .opp-map").and(page.locator(":not(.opp-locked-back *)"))).toHaveCount(0);
  await page.getByRole("button", { name: "Compléter mon profil" }).click();
  await expect(page).toHaveURL(/#profile$/);
});

test("The home page shows the Académie without an advisor, and clubs dealt for the week", async ({ page }) => {
  await page.goto("/app/#dashboard");
  await expect(page.locator(".academy-card")).toBeVisible();
  await expect(page.getByRole("link", { name: "Écrire à mon conseiller" })).toHaveCount(0);
  await expect(page.locator(".club-carousel .club-card")).toHaveCount(6);
});

test("A club card opens from anywhere on it, not only from its button", async ({ page }) => {
  await page.goto("/app/#network");
  const card = page.locator(".club-card").first();
  const name = await card.locator("h3").innerText();
  const box = (await card.boundingBox())!;
  // A real press: the button shrinks while held, and the card must still answer.
  await page.mouse.move(box.x + box.width / 2, box.y + 30);
  await page.mouse.down();
  await page.waitForTimeout(200);
  await page.mouse.up();
  await expect(page.getByRole("heading", { name, level: 1 }).or(page.getByRole("dialog").getByText(name).first())).toBeVisible();
});

test("A player who signed up directly answers three questions once, and they fill the profile", async ({ page }) => {
  await mockBilling(page, freeAccount);
  const saved: { profile: Record<string, string>; answers?: Record<string, string> }[] = [];
  await page.route("**/api/profile/", (route) => {
    if (route.request().method() === "GET") return route.fulfill({ json: { profile: null, answers: {} } });
    saved.push(route.request().postDataJSON());
    return route.fulfill({ json: { ok: true } });
  });
  await page.goto("/app/#dashboard");
  const welcome = page.getByRole("dialog");
  await expect(welcome.getByRole("heading", { name: "Tu joues à quel poste ?" })).toBeVisible();
  await welcome.getByRole("button", { name: "Attaquant" }).click();
  await welcome.getByRole("button", { name: "Régional" }).click();
  await welcome.getByRole("button", { name: "Le plus haut possible" }).click();
  await expect(welcome.getByRole("heading", { name: "C’est noté." })).toBeVisible();
  await welcome.getByRole("button", { name: "Continuer" }).click();
  await expect(welcome).toHaveCount(0);
  const answers = { position: "Attaquant", level: "Régional", goal: "Le plus haut possible" };
  await expect.poll(() => saved.at(-1)?.answers).toEqual(answers);
  expect(saved.at(-1)!.profile).toMatchObject(answers);
});

// The fictional build keeps the member area open for the other tests; this flag asks for the door.
const door = (page: import("@playwright/test").Page) => page.addInitScript(() => localStorage.setItem("nextmove.abonnes", "1"));

test("The member area is closed to visitors, who are shown the way in", async ({ page }) => {
  await door(page);
  await page.goto("/app/#network");
  await expect(page.getByRole("heading", { name: "L’espace membre est réservé aux abonnés." })).toBeVisible();
  await expect(page.getByRole("link", { name: /Trouver mon club/ })).toHaveAttribute("href", "/decouvrir/");
  await expect(page.getByRole("link", { name: "Voir les offres" })).toHaveAttribute("href", "/#tarifs");
  await expect(page.locator(".club-card, .app-shell")).toHaveCount(0);
});

test("An account without a subscription can only choose one, and no recharge", async ({ page }) => {
  await door(page);
  const billing = await mockBilling(page, freeAccount);
  await page.goto("/app/#network");
  await expect(page.getByRole("heading", { name: "Il ne manque que ton abonnement." })).toBeVisible();
  await expect(page.locator(".nm-plan")).toHaveCount(3);
  await expect(page.locator(".nm-pack, .club-card, .app-shell")).toHaveCount(0);
  await page.locator(".nm-plan").nth(1).getByRole("button").click();
  await expect.poll(() => billing.checkouts).toEqual([{ product: "medium" }]);
});

test("A subscriber and a member of the team go straight in", async ({ page }) => {
  await door(page);
  const billing = await mockBilling(page, subscriber("starter"));
  await page.goto("/app/#network");
  await expect(page.locator(".club-card").first()).toBeVisible();
  billing.account = { ...freeAccount, admin: true } as typeof billing.account;
  await page.reload();
  await expect(page.locator(".club-card").first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Il ne manque que ton abonnement." })).toHaveCount(0);
});
