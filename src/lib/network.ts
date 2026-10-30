import { contacts, type Contact, type ContactTier } from "./catalogue";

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
    price: "Dès 10 Moves",
  },
  {
    id: "premium",
    label: "Premium",
    stars: 3,
    subtitle: "Une ligne directe",
    description: "Téléphones des coachs et décideurs.",
    price: "Dès 15 Moves",
  },
] as const;
export const contactTier = (tier: ContactTier) =>
  contactTiers.find((t) => t.id === tier)!;
export const contactChannel = (c: Contact) =>
  c.channel === "phone" ? "Téléphone" : "E-mail";
export type NetworkFilters = {
  region: string;
  category: string;
  level: string;
  query: string;
  channel: string;
  tier: string;
};
export const initialNetworkFilters: NetworkFilters = {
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
    (filters.region === "Toutes les régions" || c.region === filters.region) &&
    (filters.category === "Toutes les catégories" ||
      c.category === "Toutes catégories" ||
      c.category === filters.category) &&
    (filters.level === "Tous les niveaux" || c.level === filters.level) &&
    (filters.channel === "all" || c.channel === filters.channel) &&
    (filters.tier === "all" || c.tier === filters.tier) &&
    matchesQuery
  );
}
export function availableContacts(filters: NetworkFilters, acquired: string[]) {
  return contacts.filter(
    (c) => !acquired.includes(c.id) && networkMatches(c, filters),
  );
}
