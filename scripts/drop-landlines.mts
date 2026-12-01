// Run: node --conditions=react-server --env-file=.env.local --import tsx scripts/drop-landlines.mts [--apply]
// Decision of 2026-12-01: no landline in the Réseau, e-mails stay. A published contact whose phone is a
// landline becomes an e-mail contact when the club gave an address, and is hidden otherwise (never
// deleted: it can be shown again). A contact a player already unlocked is left alone and listed.
import { getAdmin } from "../src/lib/server/admin";
import { contactSecret } from "../src/lib/server/contact-secrets";
import { contentPrivate, contentRows, serverCatalogue } from "../src/lib/server/content";
import { checkContent } from "../src/lib/content-validate";
import { classifyRole, contactOffer } from "../src/lib/contact-rules";

const apply = process.argv.includes("--apply");
const admin = getAdmin();
const digits = (v: string) => v.replace(/\D/g, "").replace(/^33/, "0");
/** French landline by its prefix; a foreign number is kept unless the engine read it as a landline. */
const frLandline = (v: string) => /^0[1-59]/.test(digits(v));

const foreignFixed = new Set<string>();
for (let from = 0; ; from += 1000) {
  const { data, error } = await admin.from("contact_findings").select("value").eq("kind", "phone").eq("mobile", false).like("value", "+%").range(from, from + 999);
  if (error) throw error;
  for (const r of data ?? []) foreignFixed.add(r.value as string);
  if ((data ?? []).length < 1000) break;
}
const landline = (v: string) => frLandline(v) || foreignFixed.has(v);

const catalogue = await serverCatalogue();
const rows = new Map((await contentRows(true)).map((r) => [r.id, r]));
const bought = new Set<string>();
for (let from = 0; ; from += 1000) {
  const { data, error } = await admin.from("purchases").select("item_id").eq("item_type", "contact").range(from, from + 999);
  if (error) throw error;
  for (const r of data ?? []) bought.add(r.item_id as string);
  if ((data ?? []).length < 1000) break;
}

const plan = { toEmail: [] as string[], toHide: [] as string[], strip: [] as string[], kept: [] as string[] };
const todo: { id: string; action: "email" | "hide" | "strip"; contact: (typeof catalogue.contacts)[number]; secret: Record<string, string> }[] = [];
for (const c of catalogue.contacts) {
  const secret = ((await contentPrivate("contact", c.id)) ?? contactSecret(c.id) ?? {}) as Record<string, string>;
  const phone = String(secret.phone ?? "");
  if (!phone || !landline(phone)) continue;
  const email = String(secret.email ?? "");
  if (bought.has(c.id)) {
    plan.kept.push(c.id);
    continue;
  }
  const action = c.channel === "phone" ? (email ? "email" : "hide") : "strip";
  plan[action === "email" ? "toEmail" : action === "hide" ? "toHide" : "strip"].push(c.id);
  todo.push({ id: c.id, action, contact: c, secret });
}
console.log(`contacts publiés : ${catalogue.contacts.length}`);
console.log(`fixe → passent en e-mail : ${plan.toEmail.length} ; masqués (aucun e-mail) : ${plan.toHide.length} ; fixe retiré d’un contact e-mail : ${plan.strip.length}`);
console.log(`déjà débloqués par un joueur, laissés : ${plan.kept.length}`);
if (!apply) {
  console.log("Simulation : rien n’a été modifié (--apply pour appliquer).");
  process.exit(0);
}
const stamp = { updated_at: new Date().toISOString() };
for (const t of todo) {
  const { id, contact, secret } = t;
  if (t.action === "hide") {
    const { error } = await admin.from("content_items").upsert({ kind: "contact", id, data: rows.get(id)?.data ?? contact, hidden: true, ...stamp });
    if (error) throw error;
    continue;
  }
  const kind = classifyRole(contact.role) ?? { role: contact.role, character: contact.character, general: contact.tier === "freemium" };
  const channel = t.action === "email" ? "email" : contact.channel;
  const offer = t.action === "email" ? contactOffer(kind as Parameters<typeof contactOffer>[0], "email", false) : { tier: contact.tier, cost: contact.cost };
  const checked = checkContent(
    "contact",
    id,
    { ...contact, channel, tier: offer.tier, cost: offer.cost || contact.cost || 1 },
    { name: secret.name ?? "", email: secret.email ?? "", phone: "", source: secret.source ?? "" },
  );
  if (!checked.ok) {
    console.error(`${id} : ${checked.error}`);
    continue;
  }
  const { error } = await admin.from("content_items").upsert({ kind: "contact", id, data: checked.data, private: checked.private, hidden: false, ...stamp });
  if (error) throw error;
}
console.log("appliqué.");
