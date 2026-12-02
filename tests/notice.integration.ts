// Run: node --conditions=react-server --import tsx tests/notice.integration.ts
// Real Supabase project and the real mailbox: the one message goes to the site's own address.
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { clubs } from "../src/lib/catalogue";
import { forgetContent } from "../src/lib/server/content";
import { removeByToken, sendNotice } from "../src/lib/server/notices";
import { loadTestEnv } from "./env";

loadTestEnv();
const service = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

test("a published contact with an e-mail is informed once, and its link removes it", async () => {
  const tag = randomUUID().slice(0, 8);
  const id = `essai-info-${tag}`;
  // The site's own mailbox, with a tag so that each run is a different coordinate.
  const [box, domain] = process.env.SMTP_USER!.split("@");
  const email = `${box}+essai-${tag}@${domain}`;
  try {
    const saved = await service.from("content_items").insert({
      kind: "contact",
      id,
      data: { id, clubId: clubs[0].id, role: "Responsable U17", character: "coach", tier: "direct", cost: 1, channel: "email", category: "U17", level: "", region: clubs[0].region },
      private: { name: "", email, phone: "", source: "https://example.com/staff" },
    });
    assert.ifError(saved.error);
    forgetContent();

    assert.equal(await sendNotice(id), "sent");
    assert.equal(await sendNotice(id), "already");
    const notice = await service.from("contact_notices").select("token, status, sent_at").eq("contact_id", id).single();
    assert.equal(notice.data!.status, "sent");
    assert.ok(notice.data!.sent_at);

    assert.equal(await removeByToken("x".repeat(32)), false);
    assert.equal(await removeByToken(notice.data!.token), true);
    const row = await service.from("content_items").select("hidden, private").eq("kind", "contact").eq("id", id).single();
    assert.equal(row.data!.hidden, true);
    assert.equal(row.data!.private, null);
    assert.equal((await service.from("contact_notices").select("status").eq("contact_id", id).single()).data!.status, "removed");
    assert.equal(await removeByToken(notice.data!.token), true);
  } finally {
    await service.from("content_items").delete().eq("kind", "contact").eq("id", id);
  }
});
