import { test, expect } from "./fixtures";
import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";

const email = "player@example.test";
const user = {
  id: "22222222-2222-4222-8222-222222222222",
  aud: "authenticated",
  role: "authenticated",
  email,
  email_confirmed_at: "2026-10-01T00:00:00Z",
  created_at: "2026-10-01T00:00:00Z",
  app_metadata: { provider: "email", providers: ["email"] },
  user_metadata: {},
  identities: [],
};
const jwt = [
  { alg: "HS256", typ: "JWT" },
  {
    sub: user.id,
    aud: "authenticated",
    role: "authenticated",
    exp: 2000000000,
    iat: 1700000000,
    email,
  },
  "signature",
]
  .map((part) =>
    typeof part === "string"
      ? part
      : Buffer.from(JSON.stringify(part)).toString("base64url"),
  )
  .join(".");
const session = {
  access_token: jwt,
  refresh_token: "test-refresh-token",
  expires_in: 3600,
  expires_at: 2000000000,
  token_type: "bearer",
  user,
};

async function mockAuth(page: Page) {
  const calls: { path: string; body: Record<string, unknown>; url: string }[] =
    [];
  await page.route(
    "https://iqxgpzbeycamdhizapcg.supabase.co/**",
    async (route) => {
      const req = route.request();
      const path = new URL(req.url()).pathname;
      const body = req.postDataJSON() ?? {};
      calls.push({ path, body, url: req.url() });
      if (path.endsWith("/token")) {
        if (body.password === "wrong-password")
          return route.fulfill({
            status: 400,
            headers: {
              "x-supabase-api-version": "2024-01-01",
              "access-control-expose-headers": "x-supabase-api-version",
            },
            json: {
              code: "invalid_credentials",
              msg: "Invalid login credentials",
            },
          });
        return route.fulfill({ json: session });
      }
      if (path.endsWith("/signup"))
        return route.fulfill({
          json: { ...user, email_confirmed_at: undefined },
        });
      if (path.endsWith("/user")) return route.fulfill({ json: user });
      if (path.endsWith("/logout")) return route.fulfill({ status: 204 });
      if (path.endsWith("/recover")) return route.fulfill({ json: {} });
      return route.fulfill({
        status: 400,
        json: { message: "Unexpected mocked request" },
      });
    },
  );
  await page.route("**/api/account", (route) =>
    route.fulfill({
      json: {
        balance: 0,
        plan: null,
        status: null,
        currentPeriodEnd: null,
        cancelAtPeriodEnd: false,
        ledger: [],
        purchases: [],
      },
    }),
  );
  return calls;
}

test("Signup sends the correct redirect, explains confirmation and remains accessible", async ({
  page,
}) => {
  const calls = await mockAuth(page);
  await page.goto("/connexion/");
  await page.getByLabel("Prénom").fill("Léa");
  await page.getByLabel("Adresse e-mail").fill(email);
  await page
    .getByLabel("Mot de passe", { exact: true })
    .fill("Unique-password-123");
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await expect(page.getByRole("status")).toContainText(
    "e-mail de confirmation",
  );
  await expect(
    page.getByText("Ton espace personnel", { exact: true }),
  ).toHaveCount(0);
  const signup = calls.find((c) => c.path.endsWith("/signup"))!;
  expect(signup.body.email).toBe(email);
  expect((signup.body.data as { first_name?: string }).first_name).toBe("Léa");
  expect(new URL(signup.url).searchParams.get("redirect_to")).toBe(
    "http://127.0.0.1:3100/connexion/",
  );
  expect(await page.locator("#auth-password").inputValue()).toBe("");
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze()
    ).violations,
  ).toEqual([]);
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 950 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
});

test("Login handles errors, persists session and signs out without importing demo data", async ({
  page,
}) => {
  const calls = await mockAuth(page);
  await page.goto("/connexion/");
  await page.getByRole("button", { name: "Se connecter", exact: true }).click();
  await page.getByLabel("Adresse e-mail").fill(email);
  await page.getByLabel("Mot de passe", { exact: true }).fill("wrong-password");
  await page.getByRole("button", { name: "Me connecter", exact: true }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "incorrect",
  );
  await page
    .getByLabel("Mot de passe", { exact: true })
    .fill("Unique-password-123");
  await page.getByRole("button", { name: "Me connecter", exact: true }).click();
  await expect(page).toHaveURL("http://127.0.0.1:3100/app/");
  const accountButton = page.getByRole("button", {
    name: "Mon compte",
    exact: true,
  });
  await accountButton.click();
  const menu = page.getByRole("navigation", { name: "Actions du compte" });
  await expect(menu.getByText(email, { exact: true })).toBeVisible();
  await expect(menu).not.toContainText("démonstration");
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze()
    ).violations,
  ).toEqual([]);
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 950 });
    const bounds = await menu.boundingBox();
    expect(bounds!.x).toBeGreaterThanOrEqual(0);
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width);
  }
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(accountButton).toBeFocused();
  await accountButton.click();
  await page.getByRole("heading", { level: 1 }).click();
  await expect(menu).toHaveCount(0);
  await accountButton.click();
  await menu.getByRole("button", { name: "Mon profil joueur" }).click();
  await expect(page).toHaveURL(/\/#profile$/);
  await expect(menu).toHaveCount(0);
  await accountButton.click();
  await menu.getByRole("button", { name: "Mes Moves" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: "Fermer", exact: true }).click();
  await page.goto("/connexion/");
  await expect(page).toHaveURL("http://127.0.0.1:3100/app/");
  await page.reload();
  await accountButton.click();
  await expect(menu.getByText(email, { exact: true })).toBeVisible();
  await menu
    .getByRole("button", { name: "Se déconnecter", exact: true })
    .click();
  await expect(
    page.getByRole("link", { name: "Se connecter ou créer un compte" }),
  ).toBeVisible();
  await expect(page).toHaveURL("http://127.0.0.1:3100/app/");
  await page.reload();
  await expect(accountButton).toHaveCount(0);
  expect(calls.filter((c) => c.path.includes("/rest/")).length).toBe(0);
});

test("Password recovery survives reload, validates matching passwords and clears the URL", async ({
  page,
}) => {
  const calls = await mockAuth(page);
  await page.goto("/connexion/");
  await page.getByRole("button", { name: "Se connecter", exact: true }).click();
  await page.getByRole("button", { name: "Mot de passe oublié ?" }).click();
  await page.getByLabel("Adresse e-mail").fill(email);
  await page.getByRole("button", { name: "Recevoir le lien" }).click();
  await expect(page.getByRole("status")).toContainText(
    "Si un compte correspond",
  );
  const recover = calls.find((c) => c.path.endsWith("/recover"))!;
  expect(new URL(recover.url).searchParams.get("redirect_to")).toBe(
    "http://127.0.0.1:3100/connexion/",
  );
  await page.goto("/app/");
  await page.goto(
    `/connexion/#access_token=${jwt}&refresh_token=test-refresh-token&expires_in=3600&token_type=bearer&type=recovery`,
  );
  await expect(page.getByLabel("Nouveau mot de passe")).toBeVisible();
  await expect(page).not.toHaveURL(/access_token/);
  await page.reload();
  await page.getByLabel("Nouveau mot de passe").fill("New-password-123");
  await page
    .getByLabel("Confirmer le mot de passe")
    .fill("Different-password-123");
  await page
    .getByRole("button", { name: "Enregistrer mon mot de passe" })
    .click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "identiques",
  );
  await page.getByLabel("Confirmer le mot de passe").fill("New-password-123");
  await page
    .getByRole("button", { name: "Enregistrer mon mot de passe" })
    .click();
  await expect(page).toHaveURL("http://127.0.0.1:3100/app/");
  expect(
    calls.some(
      (c) => c.path.endsWith("/user") && c.body.password === "New-password-123",
    ),
  ).toBe(true);
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Mon compte", exact: true }),
  ).toBeVisible();
});

test("Expired links and rate limits show actionable messages without exposing raw errors", async ({
  page,
}) => {
  await mockAuth(page);
  await page.goto(
    "/connexion/#error=access_denied&error_code=otp_expired&error_description=internal-detail",
  );
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "expiré",
  );
  await expect(page).not.toHaveURL(/error=/);
  await page
    .getByRole("button", { name: "Créer un compte", exact: true })
    .click();
  await page.route("**/auth/v1/signup**", (route) =>
    route.fulfill({
      status: 429,
      json: { code: "over_email_send_rate_limit", msg: "internal detail" },
    }),
  );
  await page.getByLabel("Prénom").fill("Léa");
  await page.getByLabel("Adresse e-mail").fill(email);
  await page
    .getByLabel("Mot de passe", { exact: true })
    .fill("Unique-password-123");
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Trop de tentatives",
  );
  await expect(
    page.getByRole("button", { name: "Créer mon compte" }),
  ).toBeEnabled();
});

test("Email confirmation opens the app and never enables password recovery", async ({
  page,
}) => {
  await mockAuth(page);
  await page.goto(
    `/connexion/#access_token=${jwt}&refresh_token=test-refresh-token&expires_in=3600&token_type=bearer&type=signup`,
  );
  await expect(
    page.getByRole("button", { name: "Mon compte", exact: true }),
  ).toBeVisible();
  await expect(page).not.toHaveURL(/access_token/);
  await expect(page.getByLabel("Nouveau mot de passe")).toHaveCount(0);
  await expect(page).toHaveURL("http://127.0.0.1:3100/app/");
  await page.getByRole("button", { name: "Mon compte", exact: true }).click();
  await expect(page.getByText(email, { exact: true })).toBeVisible();
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze()
    ).violations,
  ).toEqual([]);
});

test("Sign-up points at the field to fix, in French, without losing the input", async ({ page }) => {
  await page.goto("/connexion/?offre=medium");
  await expect(page.locator(".auth-steps li").first()).toHaveAttribute("aria-current", "step");
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await expect(page.locator("#auth-first-name-error")).toContainText("Indique ton prénom");
  await expect(page.locator("#auth-first-name")).toBeFocused();
  await page.locator("#auth-first-name").fill("Léa");
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await expect(page.locator("#auth-email-error")).toContainText("adresse e-mail valide");
  await expect(page.locator("#auth-email")).toBeFocused();
  await expect(page.locator("#auth-email")).toHaveAttribute("aria-invalid", "true");
  await page.locator("#auth-email").fill("toi@exemple.fr");
  await expect(page.locator("#auth-email-error")).toHaveCount(0);
  await page.locator("#auth-password").fill("court");
  await page.locator("#auth-password").blur();
  await expect(page.locator("#auth-password-error")).toContainText("8 caractères");
  await expect(page.locator("#auth-email")).toHaveValue("toi@exemple.fr");
});
