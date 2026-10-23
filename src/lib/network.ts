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
export const networkCharacters = [
  { id: "welcome", label: "Accueil" },
  { id: "coach", label: "Coaching" },
  { id: "staff", label: "Staff" },
  { id: "scout", label: "Recrutement" },
  { id: "director", label: "Direction & agents" },
] as const;
export const contactTier = (tier: ContactTier) =>
  contactTiers.find((t) => t.id === tier)!;
export const characterImage = (c: Contact) =>
  `/images/network/${c.character}.webp`;
export const contactChannel = (c: Contact) =>
  c.channel === "phone" ? "Téléphone" : "E-mail";
export type NetworkFilters = {
  region: string;
  category: string;
  level: string;
  character: string;
};
export const initialNetworkFilters: NetworkFilters = {
  region: "Toutes les régions",
  category: "Toutes les catégories",
  level: "Tous les niveaux",
  character: "all",
};
export function networkMatches(c: Contact, filters: NetworkFilters) {
  return (
    (filters.region === "Toutes les régions" || c.region === filters.region) &&
    (filters.category === "Toutes les catégories" ||
      c.category === "Toutes catégories" ||
      c.category === filters.category) &&
    (filters.level === "Tous les niveaux" || c.level === filters.level) &&
    (filters.character === "all" || c.character === filters.character)
  );
}
export function availableContacts(
  filters: NetworkFilters,
  tier: ContactTier,
  acquired: string[],
) {
  return contacts.filter(
    (c) =>
      c.tier === tier && !acquired.includes(c.id) && networkMatches(c, filters),
  );
}
