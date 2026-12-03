import { fromPerfmaster } from "@/lib/attribution";
import { getAdmin } from "@/lib/server/admin";
import { keepAttribution, keptAttribution, reportToPerfmaster } from "@/lib/server/attribution";
import { mailReady, sendMail } from "@/lib/server/mail";
import { reply } from "@/lib/server/path-orders";
import { tooMany } from "@/lib/server/rate-limit";
import { siteUrl } from "@/lib/server/site";

export const dynamic = "force-dynamic";

/**
 * The sign-in link of the path, sent from the site's own mailbox.
 * Supabase builds the link (same link, same session as its own e-mail); only the sending changes,
 * because its mails through Hostinger never arrived while the site's own ones do.
 */

const HOUR = 3_600_000;
const perAddress = new Map<string, number[]>();
/** At most 3 links an hour to one address: nobody can flood someone else's inbox. */
function addressFlooded(email: string) {
  const now = Date.now();
  const recent = (perAddress.get(email) ?? []).filter((at) => now - at < HOUR);
  if (recent.length >= 3) return true;
  perAddress.set(email, [...recent, now]);
  if (perAddress.size > 5000) perAddress.clear();
  return false;
}

/** Where the link leads back: the path's questions, on this site (or the local preview). */
function backTo(request: Request, body: Record<string, unknown>) {
  const site = siteUrl();
  const origin = request.headers.get("origin") ?? "";
  const base = [site, "http://localhost:3200"].includes(origin) ? origin : site;
  const p = new URLSearchParams({ etape: "parcours" });
  for (const key of ["niveau", "joue"] as const) {
    const v = body[key];
    if (typeof v === "string" && /^[\p{L}\d -]{1,40}$/u.test(v)) p.set(key, v);
  }
  return `${base}/decouvrir/?${p}`;
}

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export async function POST(request: Request) {
  if (tooMany(request, 8, "path-email-link")) return reply({ error: "too_many" }, 429);
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return reply({ error: "bad_request" }, 400);
  }
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase().slice(0, 160) : "";
  if (!/^[^\s@,;<>()]+@[^\s@,;<>()]+\.[a-z]{2,}$/.test(email)) return reply({ error: "bad_email" }, 400);
  if (!mailReady()) return reply({ error: "mail_unavailable" }, 503);
  if (addressFlooded(email)) return reply({ error: "too_many" }, 429);

  const admin = getAdmin();
  const redirectTo = backTo(request, body);
  try {
    let made = await admin.auth.admin.generateLink({ type: "magiclink", email, options: { redirectTo } });
    if (made.error && /not.*found|no user/i.test(made.error.message)) {
      // First time here: the account is opened now, and confirmed only when the link is clicked.
      const created = await admin.auth.admin.createUser({ email, email_confirm: false, user_metadata: { via: "path" } });
      if (created.error && !/already/i.test(created.error.message)) throw new Error(`createUser: ${created.error.status}`);
      made = await admin.auth.admin.generateLink({ type: "magiclink", email, options: { redirectTo } });
    }
    if (made.error) throw new Error(`generateLink: ${made.error.status} ${made.error.message}`);
    const link = made.data.properties.action_link;
    // Where the player came from, kept with the account they just opened (first touch).
    const user = made.data.user;
    const isNew = Date.now() - new Date(user.created_at).getTime() < 5 * 60_000;
    if (isNew && (await keepAttribution(user.id, body.attrib))) {
      const kept = await keptAttribution(user.id);
      if (fromPerfmaster(kept))
        await reportToPerfmaster({ event: "signup", meta: kept ?? {}, email, stripeEventId: `signup:${user.id}` });
    }
    await sendMail({
      to: email,
      subject: "Ton lien pour continuer sur NextMoov",
      text: `Salut,\n\nClique sur ce lien pour te connecter et retrouver tes réponses :\n${link}\n\nLe lien marche une seule fois, pendant une heure. Si tu n’as rien demandé, ignore ce message.\n\nL’équipe NextMoov`,
      html: `<!doctype html><html lang="fr"><body style="margin:0;padding:0;background:#ffffff;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:40px 20px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#0b0d0c;">
<tr><td style="font-size:22px;font-weight:800;padding-bottom:16px;">NextMoov</td></tr>
<tr><td style="font-size:16px;line-height:1.5;padding-bottom:24px;">Clique sur le bouton pour te connecter et retrouver tes réponses. Les clubs qui te correspondent t’attendent.</td></tr>
<tr><td style="padding-bottom:24px;"><a href="${escape(link)}" style="display:inline-block;background:#22ee44;color:#0b0d0c;font-weight:700;font-size:16px;text-decoration:none;padding:14px 24px;border-radius:12px;">Continuer sur NextMoov</a></td></tr>
<tr><td style="font-size:13px;line-height:1.5;color:#5b615e;">Le lien marche une seule fois, pendant une heure. Si tu n’as rien demandé, ignore ce message.</td></tr>
</table></td></tr></table></body></html>`,
    });
    return reply({ ok: true });
  } catch (error) {
    console.error(`path email link: ${error instanceof Error ? error.message : "unknown error"}`);
    return reply({ error: "mail_unavailable" }, 502);
  }
}
