import "server-only";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { publisher } from "@/lib/legal";
import { everyRow, getAdmin } from "./admin";
import { contactSecret } from "./contact-secrets";
import { contentPrivate, serverCatalogue } from "./content";
import { mailReady, sendMail } from "./mail";
import { readCoordinate, removeCoordinate } from "./removals";
import { siteUrl } from "./site";

type Facts = { email: string; phone: string; name: string; source: string };

async function factsOf(id: string): Promise<Facts | null> {
  const managed = await contentPrivate("contact", id).catch(() => null);
  const s = managed ?? contactSecret(id);
  if (!s) return null;
  return {
    email: String(s.email ?? "").trim().toLowerCase(),
    phone: String(s.phone ?? ""),
    name: String(s.name ?? "").trim(),
    source: String(s.source ?? ""),
  };
}

/**
 * The message a listed person receives once. Wording given by the founders on 2026-11-28;
 * the details the law asks for (purpose, legal basis, retention, CNIL) are on the linked pages.
 */
export function noticeText(p: { name: string; email: string; phone?: string; role: string; club: string; source: string; link: string }) {
  const site = siteUrl();
  const who = p.name ? `${p.name}, ${p.role} au sein de ${p.club}, est référencé(e)` : `le contact « ${p.role} » de ${p.club} est référencé`;
  const from = /^https?:\/\//.test(p.source) ? `sur cette page publique (${p.source})` : "sur une page publique du club, de sa ligue ou de son district";
  // The card itself is not public: the message states the coordinates instead of linking to them.
  const held = [p.email, p.phone].filter(Boolean).join(" · ");
  return {
    subject: `Information : vos coordonnées professionnelles sont référencées sur ${publisher.brand}`,
    text: `Bonjour,

Nous vous informons que ${who} sur ${publisher.brand}, une plateforme de mise en relation entre joueurs et professionnels du monde du football.

Les coordonnées professionnelles collectées ${from} sont les suivantes : ${held}.

Conformément au RGPD, toute demande de modification, de suppression ou d’opposition peut être soumise sur cette page : ${site}/personnes-referencees/
Retrait immédiat, en un clic : ${p.link}

Nous vous invitons à transmettre cette information à la personne concernée.

Politique de confidentialité : ${site}/confidentialite/

Cordialement,

L’équipe ${publisher.brand}
${publisher.email}`,
  };
}

/**
 * Informs the person behind a published contact, once. Contacts without an e-mail are left
 * to the general information page. Returns what happened, and never throws for a refused message.
 */
export async function sendNotice(contactId: string): Promise<"sent" | "no_email" | "already" | "failed" | "unknown"> {
  const admin = getAdmin();
  const facts = await factsOf(contactId);
  if (!facts) return "unknown";
  if (!readCoordinate(facts.email)) return "no_email";
  const { data: known, error } = await admin
    .from("contact_notices")
    .select("token, status, attempts")
    .eq("contact_id", contactId)
    .maybeSingle();
  if (error) throw error;
  if (known && known.status !== "failed") return "already";
  const all = await serverCatalogue();
  const contact = all.contacts.find((c) => c.id === contactId);
  if (!contact) return "unknown";
  const club = all.clubs.find((c) => c.id === contact.clubId);
  const token = known?.token ?? randomBytes(24).toString("base64url");
  let status: "sent" | "failed" = "sent";
  try {
    await sendMail({
      to: facts.email,
      ...noticeText({
        name: facts.name,
        email: facts.email,
        phone: facts.phone,
        role: contact.role,
        club: club?.name ?? "votre club",
        source: facts.source,
        link: `${siteUrl()}/retrait/?t=${token}`,
      }),
    });
  } catch (e) {
    console.error(`notice: ${(e as { responseCode?: number }).responseCode ?? (e as Error).message}`);
    status = "failed";
  }
  const saved = await admin.from("contact_notices").upsert({
    contact_id: contactId,
    token,
    status,
    attempts: (known?.attempts ?? 0) + 1,
    sent_at: status === "sent" ? new Date().toISOString() : null,
  });
  if (saved.error) throw saved.error;
  return status;
}

const GENERIC =
  /^(contact|contacts|secretariat|secretaire|info|infos|information|accueil|club|bureau|administration|admin|direction|siege|recrutement|sportif|sport|foot|football|communication|com|presse|hello|bonjour|mairie|association|asso|ecoledefoot|jeunes|seniors|feminines|educateurs|technique|webmaster|[0-9]+)([._-]?[a-z0-9]*)?$/;

/**
 * True when an address reads as the mailbox of the club itself and not of one person:
 * a usual office word, a licence number, or the name of the club. A person's address, even
 * at the club's domain, is personal data and must be informed.
 */
export function isClubAddress(email: string, clubName: string): boolean {
  const local = email.split("@")[0].toLowerCase();
  if (GENERIC.test(local)) return true;
  const letters = (v: string) => v.normalize("NFD").replace(/[^a-z0-9]/gi, "").toLowerCase();
  const club = letters(clubName);
  const box = letters(local);
  if (box.length < 3) return false;
  const initials = clubName.split(/[\s'’-]+/).filter(Boolean).map((w) => w[0]).join("").toLowerCase();
  return club.includes(box) || box.includes(club) || (initials.length >= 3 && box.startsWith(initials));
}

export type NoticeRow = {
  id: string;
  club: string;
  role: string;
  email: string;
  /** The mailbox of the club: no personal data, no message required. */
  clubAddress: boolean;
  status: "todo" | "sent" | "failed" | "removed";
  sentAt: string | null;
};

/** Every published contact that has an e-mail, with what the law asks for it and what was done. */
export async function noticeBoard(): Promise<{ ready: boolean; phoneOnly: number; rows: NoticeRow[] }> {
  const admin = getAdmin();
  const all = await serverCatalogue();
  const clubs = new Map(all.clubs.map((c) => [c.id, c.name]));
  const emails = new Map<string, string>();
  const withPhone = new Set<string>();
  const managed = await everyRow<{ id: string; private: { email?: string; phone?: string } | null }>((from, to) =>
    admin.from("content_items").select("id, private").eq("kind", "contact").not("private", "is", null).order("id").range(from, to),
  );
  const typed = new Set<string>();
  for (const row of managed) {
    typed.add(row.id);
    if (row.private?.email) emails.set(row.id, row.private.email.trim().toLowerCase());
    else if (row.private?.phone) withPhone.add(row.id);
  }
  try {
    const file = JSON.parse(readFileSync(path.join(process.cwd(), "data", "contact-secrets.json"), "utf8")) as Record<string, { email?: string; phone?: string }>;
    for (const [id, s] of Object.entries(file)) {
      if (typed.has(id)) continue;
      if (s.email) emails.set(id, s.email.trim().toLowerCase());
      else if (s.phone) withPhone.add(id);
    }
  } catch {
    console.error("notices: contact-secrets unreadable");
  }
  const done = await everyRow<{ contact_id: string; status: NoticeRow["status"]; sent_at: string | null }>((from, to) =>
    admin.from("contact_notices").select("contact_id, status, sent_at").order("contact_id").range(from, to),
  );
  const state = new Map(done.map((r) => [r.contact_id, r]));
  const rows: NoticeRow[] = [];
  let phoneOnly = 0;
  for (const contact of all.contacts) {
    const email = emails.get(contact.id);
    if (!email) {
      if (withPhone.has(contact.id)) phoneOnly++;
      continue;
    }
    const club = clubs.get(contact.clubId) ?? "";
    rows.push({
      id: contact.id,
      club,
      role: contact.role,
      email,
      clubAddress: isClubAddress(email, club),
      status: state.get(contact.id)?.status ?? "todo",
      sentAt: state.get(contact.id)?.sent_at ?? null,
    });
  }
  rows.sort((a, b) => Number(a.clubAddress) - Number(b.clubAddress) || a.club.localeCompare(b.club, "fr") || a.id.localeCompare(b.id));
  return { ready: mailReady(), phoneOnly, rows };
}

/** The personal link of a notice: takes every coordinate of that contact out. False for an unknown link. */
export async function removeByToken(token: string): Promise<boolean> {
  if (!/^[A-Za-z0-9_-]{24,64}$/.test(token)) return false;
  const admin = getAdmin();
  const { data: notice, error } = await admin.from("contact_notices").select("contact_id, status").eq("token", token).maybeSingle();
  if (error) throw error;
  if (!notice) return false;
  if (notice.status === "removed") return true;
  const facts = await factsOf(notice.contact_id);
  for (const raw of [facts?.email, facts?.phone]) {
    const coordinate = raw ? readCoordinate(raw) : null;
    if (coordinate) await removeCoordinate(coordinate, "link", null);
  }
  const saved = await admin.from("contact_notices").update({ status: "removed" }).eq("contact_id", notice.contact_id);
  if (saved.error) throw saved.error;
  return true;
}
