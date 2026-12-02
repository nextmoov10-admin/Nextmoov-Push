// Run: node --conditions=react-server --import tsx tests/server-libs.integration.ts
// Uses the real Supabase project; the test user is always removed.
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { requireUser } from "../src/lib/server/auth";
import { getStripe } from "../src/lib/server/stripe";
import { loadTestEnv } from "./env";

loadTestEnv();

const service = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);
const anon = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);
const req = (authorization?: string) =>
  new Request("http://x/api", authorization ? { headers: { authorization } } : {});

async function expect401(r: Awaited<ReturnType<typeof requireUser>>) {
  assert.ok(r instanceof Response);
  assert.equal(r.status, 401);
  assert.deepEqual(await r.json(), { error: "unauthorized" });
}

test("requireUser rejects missing, malformed and invalid tokens", async () => {
  await expect401(await requireUser(req()));
  await expect401(await requireUser(req("Token abc")));
  await expect401(await requireUser(req("Bearer ")));
  await expect401(await requireUser(req("Bearer not-a-real-token")));
});

test("requireUser accepts a valid token", async () => {
  const email = `server-libs-${randomUUID()}@example.com`;
  const password = `Pw-${randomUUID()}`;
  const created = await service.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  assert.ifError(created.error);
  const id = created.data.user!.id;
  try {
    const session = await anon.auth.signInWithPassword({ email, password });
    assert.ifError(session.error);
    const r = await requireUser(
      req(`Bearer ${session.data.session!.access_token}`),
    );
    assert.ok(!(r instanceof Response));
    assert.equal(r.id, id);
  } finally {
    await service.auth.admin.deleteUser(id);
  }
});

test("getStripe refuses a non test key", () => {
  const saved = process.env.STRIPE_SECRET_KEY;
  try {
    for (const bad of ["pk_live_abc", "rk_test_abc", "", undefined]) {
      if (bad === undefined) delete process.env.STRIPE_SECRET_KEY;
      else process.env.STRIPE_SECRET_KEY = bad;
      assert.throws(() => getStripe(), /sk_test_ or sk_live_/);
    }
    process.env.STRIPE_SECRET_KEY = "sk_test_dummy";
    assert.ok(getStripe());
  } finally {
    process.env.STRIPE_SECRET_KEY = saved;
  }
});
