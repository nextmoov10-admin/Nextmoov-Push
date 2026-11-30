// Run: node --import tsx scripts/engine-watch.mts           (says what it sees, sends nothing)
//      node --import tsx scripts/engine-watch.mts --apply   (sends the e-mail when needed)
// Watches the search engine from outside: when it has given no sign of life for more than an
// hour while nobody paused it, one e-mail goes to the team; one more when it is back.
// Launched every quarter of an hour by nextmove-watch.timer.
import { execFileSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
import nodemailer from "nodemailer";

process.loadEnvFile(".env.local");
const apply = process.argv.includes("--apply");
const SILENCE_MS = 75 * 60_000;
const service = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const read = async <T,>(key: string): Promise<T | null> => {
  const { data, error } = await service.from("scraper_settings").select("value").eq("key", key).maybeSingle();
  if (error) throw error;
  return (data?.value as T | undefined) ?? null;
};
const write = async (key: string, value: unknown) => {
  const { error } = await service.from("scraper_settings").upsert({ key, value, updated_at: new Date().toISOString() }, { onConflict: "key" });
  if (error) throw error;
};
const to = (process.env.ALERT_EMAIL ?? process.env.ADMIN_EMAILS ?? "").split(",").map((a) => a.trim()).filter(Boolean);

async function mail(subject: string, text: string) {
  if (!apply) return console.log(`(essai, rien n'est envoyé) ${subject}`);
  if (!to.length || !process.env.SMTP_HOST) return console.log("aucune adresse d'alerte ou boîte d'envoi : rien n'est parti");
  const port = Number(process.env.SMTP_PORT ?? 465);
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD },
  });
  await transport.sendMail({ from: `"NextMoov" <${process.env.SMTP_USER}>`, to, subject, text });
  console.log(`e-mail envoyé : ${subject}`);
}

async function main() {
  const [beat, control, watch] = await Promise.all([
    read<{ at: string; state: string }>("heartbeat"),
    read<{ paused?: boolean }>("control"),
    read<{ down?: boolean; since?: string }>("watch"),
  ]);
  let running = "inconnu";
  try {
    running = execFileSync("systemctl", ["is-active", "nextmove-scraper"], { encoding: "utf8" }).trim();
  } catch (e) {
    running = String((e as { stdout?: string }).stdout ?? "arrêté").trim() || "arrêté";
  }
  // `--silent=90` pretends the last sign of life is 90 minutes old: only for a dry run.
  const pretend = Number(process.argv.find((a) => a.startsWith("--silent="))?.slice(9));
  const silent = !apply && pretend ? pretend * 60_000 : beat ? Date.now() - new Date(beat.at).getTime() : Infinity;
  const down = !control?.paused && silent > SILENCE_MS;
  const minutes = Number.isFinite(silent) ? Math.round(silent / 60_000) : null;
  console.log(`moteur : service ${running}, dernier signe de vie ${minutes === null ? "jamais" : `il y a ${minutes} min`}, ${control?.paused ? "en pause" : "pas en pause"}`);
  if (down && !watch?.down) {
    await mail(
      "NextMoov : le moteur de recherche ne répond plus",
      `Bonjour,

Le moteur qui cherche les contacts n'a donné aucun signe de vie depuis ${minutes === null ? "son installation" : `${minutes} minutes`}, alors que personne ne l'a mis en pause.

État du service sur le serveur : ${running}.

Tant qu'il est arrêté, aucun nouveau contact n'arrive dans « À vérifier » et les contacts en ligne ne sont plus recontrôlés. Le serveur tente de le relancer seul ; si tu reçois ce message, c'est que cela n'a pas suffi.

Ce que tu peux regarder : l'onglet « Moteur » de l'administration, https://nextmoov.fr/admin/

Tu recevras un second message quand il sera reparti.

NextMoov`,
    );
    if (apply) await write("watch", { down: true, since: new Date().toISOString() });
  } else if (!down && watch?.down) {
    await mail(
      "NextMoov : le moteur de recherche est reparti",
      `Bonjour,

Le moteur de recherche de contacts donne de nouveau signe de vie${watch.since ? ` (il était muet depuis le ${new Date(watch.since).toLocaleString("fr-FR", { timeZone: "Europe/Paris" })})` : ""}.

NextMoov`,
    );
    if (apply) await write("watch", { down: false });
  }
}

main().catch((e) => {
  console.error(`engine-watch: ${(e as { code?: string }).code ?? (e as Error).message}`);
  process.exit(1);
});
