import {
  clubs,
  contacts,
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
    price: "Gratuit",
  },
  {
    id: "classic",
    label: "Classique",
    stars: 2,
    subtitle: "Construis tes connexions",
    description: "E-mails du staff, jeunes et agents.",
    price: "Dès 2 Moves",
  },
  {
    id: "premium",
    label: "Premium",
    stars: 3,
    subtitle: "Une ligne directe",
    description: "Téléphones des coachs et décideurs.",
    price: "Dès 3 Moves",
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
export const clubPlace = (club: Club) =>
  [club.city, club.region].filter(Boolean).join(" · ");
export function clubOf(c: Contact) {
  return clubs.find((club) => club.id === c.clubId)!;
}
export function clubContacts(clubId: string) {
  return contacts.filter((c) => c.clubId === clubId);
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
