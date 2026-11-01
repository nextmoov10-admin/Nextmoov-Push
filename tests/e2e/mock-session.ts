import type { Page } from "@playwright/test";

const user = {
  id: "22222222-2222-4222-8222-222222222222",
  aud: "authenticated",
  role: "authenticated",
  email: "player@example.test",
  email_confirmed_at: "2026-10-01T00:00:00Z",
  created_at: "2026-10-01T00:00:00Z",
  app_metadata: { provider: "email", providers: ["email"] },
  user_metadata: {},
  identities: [],
};
const token = [
  '{"alg":"HS256","typ":"JWT"}',
  JSON.stringify({
    sub: user.id,
    aud: "authenticated",
    role: "authenticated",
    exp: 2000000000,
    iat: 1700000000,
  }),
  "signature",
]
  .map((part, i) => (i === 2 ? part : Buffer.from(part).toString("base64url")))
  .join(".");
const session = {
  access_token: token,
  refresh_token: "test-refresh-token",
  expires_in: 3600,
  expires_at: 2000000000,
  token_type: "bearer",
  user,
};

/** Signed-in player, with Supabase Auth answered in the browser. */
export async function signIn(page: Page, { expired = false } = {}) {
  // An expired access token makes Supabase refresh before it reports any session.
  const stored = expired ? { ...session, expires_at: 1700000000 } : session;
  await page.addInitScript((value) => {
    // Once the session is cleared, a later page load must find it cleared.
    if (sessionStorage.getItem("test.session-seeded")) return;
    sessionStorage.setItem("test.session-seeded", "1");
    localStorage.setItem("sb-iqxgpzbeycamdhizapcg-auth-token", value);
  }, JSON.stringify(stored));
  await page.route("https://iqxgpzbeycamdhizapcg.supabase.co/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/token")) return route.fulfill({ json: session });
    if (path.endsWith("/user")) return route.fulfill({ json: user });
    if (path.endsWith("/logout")) return route.fulfill({ status: 204 });
    return route.fulfill({
      status: 400,
      json: { message: "Unexpected mocked request" },
    });
  });
}

/** Signed-in player whose guide requests are answered by a mocked /api/guides/*. */
export async function signInWithGuides(
  page: Page,
  paragraphs: string[] | null,
) {
  await signIn(page);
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
  await page.route("**/api/guides/*", (route) =>
    paragraphs
      ? route.fulfill({ json: { paragraphs } })
      : route.fulfill({ status: 403, json: { error: "forbidden" } }),
  );
}
