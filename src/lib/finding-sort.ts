// Sorts what the search engine found before a human looks at it. Nothing here publishes:
// it only says which findings can be validated together and which deserve a second look.
import { classifyRole, inTarget } from "./contact-rules";

// « hold »: a good contact outside today's search (a team under U14, a club below regional
// level). Kept for the day the search widens: neither validated nor rejected in batches.
export type FindingBucket = "sure" | "check" | "off" | "hold";
type Sortable = { kind: "phone" | "email"; value: string; methods: string[]; score: number; role_raw: string };

const hostOf = (site: string) => {
  try {
    return new URL(site).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
};

/**
 * « sure »: a function two readings by a model agree on; or, for what no model read, what the
 * site itself presents as a way to reach the club: a clickable phone or e-mail link,
 * structured data, or an address at the club's own domain.
 * « off »: the function read beside it has nothing to do with recruiting a player.
 * « check »: everything else, a number or an address only read in the text of a page.
 */
export function findingBucket(
  f: Sortable,
  club: { site: string; agency?: boolean; note?: string },
  /** Names of the other clubs where the very same number or address was found. */
  alsoAt: string[] = [],
): { bucket: FindingBucket; why: string } {
  if (!club.agency && !classifyRole(f.role_raw || "club"))
    return { bucket: "off", why: "Fonction sans lien avec le recrutement" };
  if (!club.agency && !inTarget(f.role_raw))
    return { bucket: "hold", why: "Catégorie plus jeune que U14 : gardée en réserve" };
  // The engine wrote the levels it read on the club's pages: a club that only plays below
  // regional level (district, Kreisliga…) is kept aside as well.
  if (!club.agency && /niveau du club : local\b/.test(club.note ?? ""))
    return { bucket: "hold", why: "Club sous le niveau régional : gardé en réserve" };
  // The same coordinate on several sites belongs to none of them: a league, a host, a web agency.
  if (alsoAt.length >= 2)
    return { bucket: "off", why: `Doublon : trouvé sur ${alsoAt.length + 1} sites différents, sans doute un prestataire ou une instance` };
  if (alsoAt.length === 1)
    return { bucket: "check", why: `Doublon : aussi trouvé chez ${alsoAt[0]}` };
  // The engine read the date of the site's last news: an abandoned site keeps old numbers.
  const stale = /dernière actualité datée : (\d{4})/.exec(club.note ?? "")?.[1];
  if (stale) return { bucket: "check", why: `Site sans actualité depuis ${stale} : contact peut-être périmé` };
  // What the founders sell is a way to reach someone whose function in the club is known. When
  // a model read the page, the function decides: sure when two readings out of three agree.
  if (f.methods.includes("accord") && f.role_raw)
    return { bucket: "sure", why: "Fonction confirmée par deux lectures de la page" };
  if (f.methods.includes("ia"))
    return { bucket: "check", why: f.role_raw ? "Fonction lue par l’IA, non confirmée par une seconde lecture" : "L’IA n’a pas trouvé de fonction sur la page" };
  if (f.methods.includes("search") && f.methods.length === 1)
    return { bucket: "check", why: "Lu dans les résultats d’une recherche web, pas sur le site du club" };
  const host = hostOf(club.site);
  // A hosted site (footeo.com, wordpress.com…) is not the club's own domain.
  const own = host && !/\.(footeo|clubeo|sportsregions|wordpress|wixsite|e-monsite|jimdofree)\.[a-z]+$/.test(`.${host}`);
  if (f.kind === "email" && own && f.value.toLowerCase().endsWith(`@${host}`))
    return { bucket: "sure", why: "Adresse au nom de domaine du site" };
  const linked = f.methods.some((m) => m === "tel_mailto" || m === "jsonld" || m === "osm");
  if (linked && f.score >= 0.6)
    return { bucket: "sure", why: f.kind === "phone" ? "Numéro cliquable sur le site" : "Adresse cliquable sur le site" };
  if (f.methods.includes("pdf") && f.role_raw)
    return { bucket: "sure", why: "Organigramme PDF du club, avec la fonction" };
  if (f.methods.includes("pdf")) return { bucket: "check", why: "Lu dans un PDF du club, sans fonction : à contrôler" };
  return { bucket: "check", why: "Lu dans le texte d’une page : à contrôler sur la source" };
}

/**
 * For each finding of a queue, the other clubs where the same number or address waits too.
 * Clubs are given by key; `nameOf` turns a key into what the reviewer reads.
 */
export function duplicatesOf(
  findings: { id: string; club_key: string; kind: string; value: string }[],
  nameOf: (clubKey: string) => string,
): Map<string, string[]> {
  const where = new Map<string, Set<string>>();
  for (const f of findings) {
    const key = `${f.kind}:${f.value.toLowerCase().replace(/\s+/g, "")}`;
    where.set(key, (where.get(key) ?? new Set()).add(f.club_key));
  }
  const out = new Map<string, string[]>();
  for (const f of findings) {
    const clubs = where.get(`${f.kind}:${f.value.toLowerCase().replace(/\s+/g, "")}`)!;
    if (clubs.size > 1) out.set(f.id, [...clubs].filter((c) => c !== f.club_key).map(nameOf));
  }
  return out;
}
