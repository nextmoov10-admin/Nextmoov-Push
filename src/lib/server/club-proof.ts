import "server-only";
import type { Catalogue } from "@/lib/content";
import { clubTier, clubTierLabels } from "@/lib/club-tiers";
import { everyRow, getAdmin } from "./admin";

/**
 * The real club sheets the sales page shows under its hero: what a player unlocks.
 * Read only. Nothing private leaves this file but the opening digits of one phone
 * number ("06"): names, numbers and addresses never reach the browser.
 */

export type ProofRow = { role: string; channel: "phone" | "email" };
export type ProofSheet = {
  id: string;
  name: string;
  logo: string | null;
  initials: string;
  level: string;
  region: string;
  contacts: number;
  locked: ProofRow[];
  /** The sporting role whose phone is shown, every digit hidden but the prefix. */
  shown: { role: string; masked: string };
};

const GENERIC = /secr[ée]tariat|contact du club|accueil|standard|pr[ée]sident|tr[ée]sori|direction du club/i;
const SPORT =
  /entra[iî]neur|coach|recrut|jeunes|formation|coordinat|sporti|technique|cat[ée]gorie|[ée]ducateur|U\s?\d{2}|gardien|seniors?|f[ée]minine/i;
const isSport = (role: string) => SPORT.test(role) && !GENERIC.test(role);

/** "06 •• •• •• ••", "+34 •• •• •• ••": the prefix only, never a digit more. */
export function maskPhone(phone: string): string | null {
  const plain = phone.replace(/[^\d+]/g, "");
  const fr = plain.replace(/^(\+33|0033)/, "0");
  if (/^0\d{9}$/.test(fr)) return `${fr.slice(0, 2)} •• •• •• ••`;
  const intl = plain.match(/^(?:\+|00)(\d{2})\d{6,}$/);
  return intl ? `+${intl[1]} •• •• •• ••` : null;
}

type Row = { id: string; data: { role?: string; channel?: string; clubId?: string }; private: { phone?: string } | null };

let cached: { at: number; phones: Map<string, string> } | null = null;
const KEEP_MS = 10 * 60_000;

/** The phone prefix of each published contact, kept ten minutes. */
async function phonePrefixes(): Promise<Map<string, string>> {
  if (cached && Date.now() - cached.at < KEEP_MS) return cached.phones;
  const rows = await everyRow<Row>((from, to) =>
    getAdmin()
      .from("content_items")
      .select("id, data, private")
      .eq("kind", "contact")
      .eq("hidden", false)
      .order("id")
      .range(from, to),
  );
  const phones = new Map<string, string>();
  for (const row of rows) {
    const masked = row.private?.phone ? maskPhone(row.private.phone) : null;
    if (masked) phones.set(row.id, masked);
  }
  cached = { at: Date.now(), phones };
  return phones;
}

const shuffle = <T,>(list: T[]) => {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

/** Up to `count` sheets, national clubs first, and the names of clubs for the moving band. */
export async function clubProof(catalogue: Catalogue, count = 12): Promise<{ sheets: ProofSheet[]; names: string[] }> {
  const clubs = catalogue.clubs.filter((c) => c.kind !== "agency");
  const phones = await phonePrefixes();
  const byClub = new Map<string, typeof catalogue.contacts>();
  for (const c of catalogue.contacts) byClub.set(c.clubId, [...(byClub.get(c.clubId) ?? []), c]);

  const sheets: ProofSheet[] = [];
  for (const club of clubs) {
    const people = byClub.get(club.id) ?? [];
    if (people.length < 4) continue;
    const shownContact = people.find((c) => isSport(c.role) && phones.has(c.id));
    if (!shownContact) continue;
    // Each role once, and not the one shown: four times the same title would look made up.
    const roles = new Set([shownContact.role]);
    const others = people.filter((c) => c.id !== shownContact.id && !roles.has(c.role) && roles.add(c.role));
    const locked = [...others.filter((c) => isSport(c.role)), ...others.filter((c) => !isSport(c.role))]
      .slice(0, 3)
      .map((c) => ({ role: c.role, channel: (c.channel === "email" ? "email" : "phone") as ProofRow["channel"] }));
    sheets.push({
      id: club.id,
      name: club.name,
      logo: club.logo || null,
      initials: club.initials,
      level: clubTierLabels[clubTier(club)],
      region: club.region || "",
      contacts: people.length,
      locked,
      shown: { role: shownContact.role, masked: phones.get(shownContact.id)! },
    });
  }
  // Best first: a crest, then sporting roles on every locked row, then a national club.
  const score = (s: ProofSheet) =>
    (s.logo ? 4 : 0) + (s.locked.length === 3 ? 4 : 0) + s.locked.filter((r) => isSport(r.role)).length + (s.level === clubTierLabels.national ? 1 : 0);
  const picked = shuffle(sheets)
    .sort((x, y) => score(y) - score(x))
    .slice(0, count);

  // A mix of levels and regions: one club per region first, then the others.
  const seen = new Set<string>();
  const firsts: string[] = [];
  const more: string[] = [];
  for (const club of shuffle(clubs)) {
    const key = `${clubTier(club)}-${club.region}`;
    (seen.has(key) ? more : firsts).push(club.name);
    seen.add(key);
  }
  return { sheets: picked, names: [...firsts, ...more].slice(0, 24) };
}
