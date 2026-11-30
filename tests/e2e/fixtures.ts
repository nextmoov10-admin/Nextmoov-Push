import { test as base, expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { signIn } from "./mock-session";

// Fixed catalogue dates must not make the tests depend on the day they run.
export const test = base.extend({
  page: async ({ page }, use) => {
    await page.clock.setFixedTime(new Date("2026-10-23T12:00:00.000Z"));
    await use(page);
  },
});
export { expect };

export type MockAccount = {
  balance: number;
  plan: string | null;
  status: string | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  ledger: { amount: number; kind: string; label: string; created_at: string }[];
  purchases: { item_type: string; item_id: string }[];
};
type SpendReply = { status?: number; result?: string; balance?: number };

export const freeAccount: MockAccount = {
  balance: 7,
  plan: null,
  status: null,
  currentPeriodEnd: null,
  cancelAtPeriodEnd: false,
  ledger: [
    {
      amount: 10,
      kind: "pack",
      label: "Pack de 10 Moves",
      created_at: "2026-10-20T10:00:00Z",
    },
    {
      amount: -3,
      kind: "contact",
      label: "Contact · Recruteur",
      created_at: "2026-10-21T10:00:00Z",
    },
  ],
  purchases: [],
};

export function subscriber(
  plan: "starter" | "medium" | "premium",
  over: Partial<MockAccount> = {},
): MockAccount {
  return {
    ...freeAccount,
    plan,
    status: "active",
    currentPeriodEnd: "2026-11-23T12:00:00Z",
    ...over,
  };
}

/**
 * Signed-in player with every billing route answered in the browser. Change
 * `billing.account` or `billing.spendReply` to change what the server answers.
 */
export async function mockBilling(
  page: Page,
  initial: MockAccount,
  { expired = false } = {},
) {
  await signIn(page, { expired });
  const billing = {
    account: initial,
    accountStatus: 200,
    accountReads: 0,
    accountHangs: false,
    spendGate: null as Promise<void> | null,
    spendReply: { result: "ok" } as SpendReply,
    spends: [] as unknown[],
    checkouts: [] as unknown[],
    checkoutReply: { json: { url: "/stripe-test/" } } as {
      status?: number;
      json: unknown;
    },
    portals: 0,
    portalStatus: 200,
  };
  await page.route("**/api/account", (route) => {
    billing.accountReads++;
    if (billing.accountHangs) return; // never answered
    return billing.accountStatus === 200
      ? route.fulfill({ json: billing.account })
      : route.fulfill({
          status: billing.accountStatus,
          json: { error: "mock" },
        });
  });
  await page.route("**/api/contacts/**", (route) =>
    route.fulfill({
      json: {
        name: "",
        email: "secretariat@example.com",
        phone: "01 00 00 00 00",
        source: "https://example.com/contact",
        toVerify: false,
      },
    }),
  );
  await page.route("**/api/spend", async (route) => {
    const body = route.request().postDataJSON() as { type: string; id: string };
    billing.spends.push(body);
    // A slow answer leaves a real window for a second click.
    await new Promise((resolve) => setTimeout(resolve, 150));
    await billing.spendGate;
    const reply = billing.spendReply;
    if (reply.status)
      return route.fulfill({ status: reply.status, json: { error: "mock" } });
    // The next account read agrees with this answer, as on the real server.
    const balance = reply.balance ?? billing.account.balance;
    billing.account = {
      ...billing.account,
      balance,
      purchases:
        reply.result === "ok" || reply.result === "duplicate"
          ? [
              ...billing.account.purchases,
              { item_type: body.type, item_id: body.id },
            ]
          : billing.account.purchases,
    };
    return route.fulfill({ json: { result: reply.result, balance } });
  });
  await page.route("**/api/checkout", (route) => {
    billing.checkouts.push(route.request().postDataJSON());
    return route.fulfill({
      status: billing.checkoutReply.status ?? 200,
      json: billing.checkoutReply.json,
    });
  });
  await page.route("**/api/portal", (route) => {
    billing.portals++;
    return billing.portalStatus === 200
      ? route.fulfill({ json: { url: "/stripe-portail/" } })
      : route.fulfill({ status: billing.portalStatus, json: { error: "mock" } });
  });
  for (const path of ["/stripe-test/", "/stripe-portail/"])
    await page.route(`**${path}`, (route) =>
      route.fulfill({
        contentType: "text/html",
        body: `<!doctype html><html lang="fr"><title>Stripe</title><h1>${path}</h1></html>`,
      }),
    );
  return billing;
}

/** The profile page: from the account menu when signed in, from the bubble otherwise. */
export async function openProfile(page: Page) {
  const account = page.getByRole("button", { name: "Mon compte", exact: true });
  if (await account.isVisible()) {
    await account.click();
    await page.getByRole("navigation", { name: "Actions du compte" }).getByRole("button", { name: "Mon profil joueur" }).click();
  } else await page.getByRole("button", { name: "Ouvrir mon profil" }).click();
}

/**
 * The offers window. The subscription button of the top bar is the way in on every screen once
 * the session is known; while it is not, the side menu or the profile page still lead there.
 */
export async function openOffersWindow(page: Page) {
  const chip = page.locator(".plan-chip");
  if (await chip.waitFor({ state: "visible", timeout: 1500 }).then(() => true, () => false)) return chip.click();
  const door = page.getByRole("button", { name: /^(Découvrir les offres|Mon abonnement)$/ });
  if (await door.first().isVisible()) return door.first().click();
  await page.getByRole("button", { name: "Ouvrir mon profil" }).click();
  await door.first().click();
}
