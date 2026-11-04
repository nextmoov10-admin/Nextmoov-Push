// Run: node --conditions=react-server --import tsx tests/contacts.integration.ts
// Real Supabase project, real imported catalogue. The player is deleted in finally.
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { GET as reveal } from "../src/app/api/contacts/[id]/route";
import { POST as spend } from "../src/app/api/spend/route";
import { contacts } from "../src/lib/catalogue";

process.loadEnvFile(".env.local");

const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const service = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  opts,
);
const anon = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  opts,
);

const ask = (id: string, token: string | null) =>
  reveal(
    new Request(`http://x/api/contacts/${id}/`, {
      headers: token ? { authorization: `Bearer ${token}` } : {},
    }),
    { params: Promise.resolve({ id }) },
  );

test("coordinates are absent from the catalogue sent to the browser", () => {
  const text = readFileSync("src/lib/catalogue.generated.json", "utf8");
  assert.doesNotMatch(text, /@[a-z0-9-]+\.[a-z]{2,}/i);
  assert.doesNotMatch(text, /\b0[1-9](?:[ .-]?\d{2}){4}\b/);
  const secrets = JSON.parse(readFileSync("data/contact-secrets.json", "utf8"));
  for (const c of contacts) {
    const { name, phone, email } = secrets[c.id];
    assert.ok(phone || email, c.id);
    if (name) assert.ok(!text.includes(name), `name of ${c.id} leaked`);
  }
});

test("coordinates are given only after the unlock, to that player only", async () => {
  const free = contacts.find((c) => c.cost === 0)!;
  const paying = contacts.find((c) => c.cost > 0)!;
  const ids: string[] = [];
  const player = async () => {
    const email = `contacts-${randomUUID()}@example.com`;
    const password = `Pw-${randomUUID()}`;
    const made = await service.auth.admin.createUser({ email, password, email_confirm: true });
    assert.ifError(made.error);
    ids.push(made.data.user!.id);
    const s = await anon.auth.signInWithPassword({ email, password });
    assert.ifError(s.error);
    return s.data.session!.access_token;
  };
  try {
    const token = await player();
    const other = await player();
    assert.equal((await ask(free.id, null)).status, 401);
    assert.equal((await ask(free.id, token)).status, 403);
    assert.equal((await ask(paying.id, token)).status, 403);
    assert.equal((await ask("inconnu", token)).status, 404);

    const bought = await spend(
      new Request("http://x/api/spend", {
        method: "POST",
        headers: { authorization: `Bearer ${token}` },
        body: JSON.stringify({ type: "contact", id: free.id }),
      }),
    );
    assert.equal((await bought.json()).result, "ok");

    const answer = await ask(free.id, token);
    assert.equal(answer.status, 200);
    assert.equal(answer.headers.get("cache-control"), "no-store");
    const body = await answer.json();
    assert.ok(body.phone || body.email);
    assert.equal((await ask(free.id, other)).status, 403);
    assert.equal((await ask(paying.id, token)).status, 403);
  } finally {
    for (const id of ids) await service.auth.admin.deleteUser(id);
  }
});
