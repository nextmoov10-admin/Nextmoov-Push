import { kilometres, placePoint } from "./geo";
import {
  agencies,
  catalogueState,
  clubs,
  contacts,
  flatPrice,
  type Club,
  type Contact,
  type ContactTier,
} from "./catalogue";

export const contactTiers = [
  {
    id: "freemium",
    label: "Freemium",
    stars: 1,
    subtitle: "Le premier point de contact",
    description: "Secrétariat et accueil du club.",
    price: flatPrice ? "1 Move" : "Gratuit",
  },
  {
    id: "classic",
    label: "Classique",
    stars: 2,
    subtitle: "Construis tes connexions",
    description: "E-mails du staff, jeunes et agents.",
    price: flatPrice ? "1 Move" : "Dès 2 Moves",
  },
  {
    id: "premium",
    label: "Premium",
    stars: 3,
    subtitle: "Une ligne directe",
    description: "Téléphones des coachs et décideurs.",
    price: flatPrice ? "1 Move" : "Dès 3 Moves",
  },
] as const;
export const contactTier = (tier: ContactTier) =>
  contactTiers.find((t) => t.id === tier)!;
export const contactChannel = (c: Contact) =>
  c.channel === "phone" ? "Téléphone" : "E-mail";
export type NetworkFilters = {
  country: string;
  region: string;
  category: string;
  level: string;
  query: string;
  channel: string;
  tier: string;
};
export const initialNetworkFilters: NetworkFilters = {
  country: "Tous les pays",
  region: "Toutes les régions",
  category: "Toutes les catégories",
  level: "Tous les niveaux",
  query: "",
  channel: "all",
  tier: "all",
};
const normalize = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
export function networkMatches(c: Contact, filters: NetworkFilters) {
  const aliases = {
    welcome: "accueil secretaire secretariat",
    coach: "coach entraineur",
    staff: "staff",
    trainer: "staff preparateur preparation physique performance",
    scout: "recruteur recrutement scout",
    director: "direction",
  };
  const searchable = normalize(
    [
      c.role,
      clubOf(c).name,
      clubOf(c).city,
      c.region,
      c.category,
      c.level,
      aliases[c.character],
      c.role.includes("Entraîneur") ? "coach" : "",
      c.channel === "phone"
        ? "numero telephone tel mobile"
        : "mail email courriel",
    ].join(" "),
  );
  const matchesQuery = normalize(filters.query)
    .trim()
    .split(/\s+/)
    .every((word) => searchable.includes(word));
  return (
    (filters.country === "Tous les pays" ||
      clubCountry(clubOf(c)) === filters.country) &&
    (filters.region === "Toutes les régions" || c.region === filters.region) &&
    (filters.category === "Toutes les catégories" ||
      c.category === filters.category ||
      (c.category === "Toutes catégories" &&
        (clubOf(c).categories?.includes(filters.category) ?? true))) &&
    (filters.level === "Tous les niveaux" || c.level === filters.level) &&
    (filters.channel === "all" || c.channel === filters.channel) &&
    (filters.tier === "all" || c.tier === filters.tier) &&
    matchesQuery
  );
}
/** What a club card says about its teams: categories, or levels without them. */
export function clubTeams(club: Club) {
  return club.categories?.length ? club.categories : clubLevels(club.id);
}
export const clubCountry = (club: Club) => club.country ?? "France";
export const clubCountries = () =>
  [...new Set(clubs.map(clubCountry))].sort((a, b) => a.localeCompare(b, "fr"));
export const clubRegions = (country: string) =>
  [
    ...new Set(
      clubs
        .filter((c) => country === "Tous les pays" || clubCountry(c) === country)
        .map((c) => c.region),
    ),
  ].sort((a, b) => a.localeCompare(b, "fr"));
/** The same region under its other names: « Méditerranée », « PACA », « Rhône-Alpes »… count once. */
const REGION_ALIASES: Record<string, string> = {
  "paris ile-de-france": "ile-de-france",
  mediterranee: "provence-alpes-cote d'azur",
  "mediterranee (paca)": "provence-alpes-cote d'azur",
  paca: "provence-alpes-cote d'azur",
  "rhone-alpes": "auvergne-rhone-alpes",
  aquitaine: "nouvelle-aquitaine",
};
/** How many distinct regions the clubs name. A country or « France » standing in for a region is no region. */
export function regionCount(list: Club[]) {
  const countries = new Set(list.map(clubCountry).map((c) => c.toLowerCase()));
  const plainName = (v: string) =>
    v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  const names = new Set<string>();
  for (const c of list) {
    const r = plainName(c.region ?? "");
    if (!r || r === "france" || countries.has(r)) continue;
    names.add(REGION_ALIASES[r] ?? r);
  }
  return names.size;
}
export const clubPlace = (club: Club) =>
  [club.city, club.region].filter(Boolean).join(" · ");
/**
 * Clubs by id and contacts by club. The screens ask for them inside loops over every club and every
 * contact: read from the lists each time, a Réseau of thousands of contacts froze a phone for seconds.
 * Rebuilt when the lists are refilled (catalogueState) or when their size changes.
 */
let lookups: { version: number; size: number; club: Map<string, Club>; staff: Map<string, Contact[]> } | null = null;
function lookup() {
  const size = clubs.length + agencies.length + contacts.length;
  if (lookups && lookups.version === catalogueState.version && lookups.size === size) return lookups;
  const club = new Map<string, Club>();
  // A club comes before an agency of the same id, as before.
  for (const a of agencies) club.set(a.id, a);
  for (const c of clubs) club.set(c.id, c);
  const staff = new Map<string, Contact[]>();
  for (const c of contacts) {
    const list = staff.get(c.clubId);
    if (list) list.push(c);
    else staff.set(c.clubId, [c]);
  }
  lookups = { version: catalogueState.version, size, club, staff };
  return lookups;
}
const NO_CONTACT: Contact[] = [];
export function clubOf(c: Contact) {
  return lookup().club.get(c.clubId)!;
}
/** The contacts of one club, in the catalogue's order. The list is shared: do not sort it in place. */
export function clubContacts(clubId: string): readonly Contact[] {
  return lookup().staff.get(clubId) ?? NO_CONTACT;
}
export function clubLevels(clubId: string) {
  return [...new Set(clubContacts(clubId).map((c) => c.level).filter(Boolean))];
}
/** Lowest paying price at this club, null when every contact is free. */
export function lowestClubPrice(clubId: string) {
  const prices = clubContacts(clubId)
    .map((c) => c.cost)
    .filter((cost) => cost > 0);
  return prices.length ? Math.min(...prices) : null;
}
/** A club matches as soon as one of its contacts does. */
export function matchingClubs(filters: NetworkFilters): Club[] {
  return clubs.filter((club) =>
    clubContacts(club.id).some((c) => networkMatches(c, filters)),
  );
}

/* ---------- Rareté, compatibilité et équipes d'un club ---------- */

export type RarityTone = "common" | "uncommon" | "rare" | "epic" | "legendary";
export type ClubRarity = { stars: 1 | 2 | 3 | 4 | 5; label: string; tone: RarityTone };
const rarities: Omit<ClubRarity, "stars">[] = [
  { label: "Commun", tone: "common" },
  { label: "Peu commun", tone: "uncommon" },
  { label: "Rare", tone: "rare" },
  { label: "Très rare", tone: "epic" },
  { label: "Légendaire", tone: "legendary" },
];
/**
 * Paid contacts make a club rare: a premium line counts 4, a classic e-mail 2,
 * a free contact nothing. Each youth category adds half a point.
 */
export function clubRarityScore(club: Club) {
  return (
    clubContacts(club.id).reduce(
      (sum, c) => sum + (c.tier === "premium" ? 4 : c.tier === "classic" ? 2 : 0),
      0,
    ) +
    (club.categories?.length ?? 0) * 0.5
  );
}
export function clubRarity(club: Club): ClubRarity {
  const score = clubRarityScore(club);
  const stars = score >= 8 ? 5 : score >= 4 ? 4 : score >= 2 ? 3 : score >= 1.5 ? 2 : 1;
  return { stars, ...rarities[stars - 1] };
}

/** French age category of a player: U(age + 1), Seniors from 20. */
export function playerCategory(age: string): string | null {
  const n = Number.parseInt(age, 10);
  if (!Number.isFinite(n) || n < 5 || n > 60) return null;
  return n >= 20 ? "Seniors" : `U${n + 1}`;
}
const categoryAge = (category: string) => {
  const m = /^U(\d+)/.exec(category);
  return m ? Number(m[1]) : category.startsWith("Seniors") ? 20 : null;
};
const sameRegionAs: Record<string, string> = {
  "Paris Île-de-France": "Île-de-France",
  "Méditerranée (PACA)": "Provence-Alpes-Côte d’Azur",
};
const regionKey = (region: string) => normalize(sameRegionAs[region] ?? region);

/** Every category the club shows: its own list plus the categories of its contacts. */
export function clubCategories(club: Club) {
  return [
    ...new Set([
      ...(club.categories ?? []),
      ...clubContacts(club.id)
        .map((c) => c.category)
        .filter((c) => c && c !== "Toutes catégories"),
    ]),
  ];
}

export type MatchProfile = { age: string; region: string; city?: string; level?: string };

/**
 * A level as a step on one ladder, from district football (1) to Ligue 1 (12). Names of the
 * 2026 reform: National 2 (8), National 1 (9), then Ligue 3 (10). Null when unreadable.
 */
export function levelStep(level: string): number | null {
  const text = normalize(level);
  const n = Number(/(\d)/.exec(text)?.[1] ?? 0);
  if (/ligue ?[123]|\bl[123]\b/.test(text)) return n ? 13 - n : 10;
  if (/national/.test(text)) return n ? 10 - n : 8;
  if (/regional|\br[123]\b/.test(text)) return n ? 7 - n : 5;
  if (/district|departemental|\bd[1-4]\b/.test(text)) return n ? Math.max(1, 4 - n) : 2;
  return null;
}

/** One part of a score: how well it fits (0 to 1) and how much it weighs. */
type Part = { fit: number; weight: number };

function categoryPart(categories: string[], age: string): Part | null {
  const category = playerCategory(age);
  if (!category) return null;
  if (categories.length === 0) return { fit: 0.5, weight: 40 };
  if (categories.includes(category)) return { fit: 1, weight: 40 };
  const years = categoryAge(category)!;
  const near = categories.some((c) => Math.abs((categoryAge(c) ?? 99) - years) <= 1);
  return { fit: near ? 0.5 : 0.1, weight: 40 };
}

/** Next door counts fully, the other end of the country hardly at all. */
function distancePart(club: Club, profile: MatchProfile): Part | null {
  const from = placePoint(profile.city ?? "", sameRegionAs[profile.region] ?? profile.region);
  const to = placePoint(club.city, sameRegionAs[club.region] ?? club.region);
  if (!from || !to) return null;
  const km = kilometres(from, to);
  const fit = km <= 40 ? 1 : km <= 150 ? 1 - ((km - 40) / 110) * 0.3 : km <= 500 ? 0.7 - ((km - 150) / 350) * 0.5 : 0.1;
  return { fit, weight: 40 };
}

/** The club's level against the player's: the same or one step above is the best fit. */
function levelPart(clubLevel: string | undefined, level: string | undefined): Part | null {
  const mine = levelStep(level ?? "");
  const theirs = levelStep(clubLevel ?? "");
  if (mine === null || theirs === null) return null;
  const gap = theirs - mine;
  const fit = gap === 0 || gap === 1 ? 1 : gap === 2 ? 0.7 : gap === -1 ? 0.6 : gap === 3 ? 0.4 : 0.15;
  return { fit, weight: 20 };
}

const scoreOf = (parts: (Part | null)[]) => {
  const known = parts.filter((p): p is Part => p !== null);
  // One criterion alone says too little to call it a score.
  if (known.length < 2) return null;
  const weight = known.reduce((n, p) => n + p.weight, 0);
  return weight ? Math.round((known.reduce((n, p) => n + p.fit * p.weight, 0) / weight) * 100) : null;
};

/**
 * How well a club fits the player, in percent: the category it plays in (40), how far it is
 * (40) and its level against the player's (20). A part that is not known on either side is
 * left out and the others share the whole. Null when fewer than two parts are known.
 */
export function clubCompatibility(club: Club, profile: MatchProfile): number | null {
  return scoreOf([
    categoryPart(clubCategories(club), profile.age),
    distancePart(club, profile),
    levelPart(club.level, profile.level),
  ]);
}

/** The same for one contact: its own category weighs first, then its club. */
export function contactCompatibility(contact: Contact, profile: MatchProfile): number | null {
  const club = clubOf(contact);
  const own = contact.category && contact.category !== "Toutes catégories" ? [contact.category] : clubCategories(club);
  return scoreOf([
    categoryPart(own, profile.age),
    distancePart(club, profile),
    levelPart(contact.level || club.level, profile.level),
  ]);
}

export type TeamBand = {
  id: string;
  label: string;
  /** Null for the band of contacts that serve the whole club. */
  category: string | null;
  contacts: Contact[];
  /** Usual staff roles the catalogue does not have yet for this team. */
  missing: string[];
};
const teamRoles = [
  { role: "Entraîneur principal", covers: /entra[iî]neur(?!.*adjoint)/i },
  { role: "Entraîneur adjoint", covers: /adjoint/i },
  { role: "Kiné", covers: /kin[ée]|m[ée]dical/i },
];
const bandOrder = (category: string) =>
  (categoryAge(category) ?? 0) * 2 - (/f[ée]minin/i.test(category) ? 1 : 0);

/** One band per team, oldest first, after the contacts of the whole club. */
export function clubBands(club: Club): TeamBand[] {
  const staff = clubContacts(club.id);
  const general = staff.filter((c) => !c.category || c.category === "Toutes catégories");
  const teams = clubCategories(club)
    .sort((a, b) => bandOrder(b) - bandOrder(a))
    .map((category) => {
      const contacts = staff.filter((c) => c.category === category);
      return {
        id: normalize(category).replace(/[^a-z0-9]+/g, "-"),
        label: /^(U\d+|Seniors)$/.test(category) ? `Équipe ${category}` : category,
        category,
        contacts,
        missing: teamRoles
          .filter((r) => !contacts.some((c) => r.covers.test(c.role)))
          .map((r) => r.role),
      };
    });
  return [
    ...(general.length
      ? [{ id: "club", label: "Tout le club", category: null, contacts: general, missing: [] }]
      : []),
    ...teams,
  ];
}

/** An agency's people in two bands: who runs it, then its agents. */
export function agencyBands(agency: Club): TeamBand[] {
  const people = clubContacts(agency.id);
  const leads = people.filter((c) => /direct|fondat|pr[eé]sident|g[eé]rant|associ[eé]|ceo/i.test(c.role));
  const agents = people.filter((c) => !leads.includes(c));
  return [
    ...(leads.length ? [{ id: "direction", label: "Directeur / Fondateur", category: null, contacts: leads, missing: [] }] : []),
    ...(agents.length ? [{ id: "agents", label: "Agents", category: null, contacts: agents, missing: [] }] : []),
  ];
}

/** A stable number in [0, 1) from a text: the same text always gives the same number. */
function chance(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return ((h >>> 0) % 100000) / 100000;
}

/**
 * The clubs shown on the home page: a different hand for each player, dealt again every
 * Monday. Clubs that fit the profile come up more often, without ever being the only ones.
 */
export function weeklyClubs(
  all: Club[],
  who: string,
  profile: MatchProfile,
  now: number,
  count = 6,
): Club[] {
  // Weeks counted from a Monday (1970-01-05).
  const week = Math.floor((now - 4 * 86_400_000) / (7 * 86_400_000));
  return all
    .map((club) => ({
      club,
      // Fit with the profile, then what makes a card worth opening (a crest, several contacts),
      // then the draw of the week.
      rank:
        (clubCompatibility(club, profile) ?? 50) / 100 +
        (club.logo ? 0.3 : 0) +
        (Math.min(clubContacts(club.id).length, 8) / 8) * 0.3 +
        chance(`${who}|${week}|${club.id}`) * 0.9,
    }))
    .sort((a, b) => b.rank - a.rank || a.club.id.localeCompare(b.club.id))
    .slice(0, count)
    .map((entry) => entry.club);
}
