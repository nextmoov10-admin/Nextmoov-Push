// Opportunities stay fictional. Clubs and contacts come from the import, without
// their coordinates: this file reaches the browser, coordinates never do.
import generated from "./catalogue.generated.json";
import { demoClubs, demoContacts } from "./catalogue-demo";
import { exampleOpportunities } from "./catalogue-examples";
import { CONTACT_MOVES } from "./plans";

export type Opportunity = {
  id: string;
  title: string;
  club: string;
  initials: string;
  type: "Essai en club" | "Stage" | "Mise en relation";
  region: string;
  city: string;
  /** France when absent. */
  country?: string;
  level: string;
  position: string;
  cost: number;
  spots: number;
  date: string;
  closesAt: string;
  image: string;
  color: string;
  description: string;
  criteria: string[];
};
const baseOpportunities: Opportunity[] = [
  {
    id: "opp-1",
    title: "Essai pour un milieu central",
    club: "FC Horizon",
    initials: "FCH",
    type: "Essai en club",
    region: "Île-de-France",
    city: "Paris",
    level: "Régional 1",
    position: "Milieu",
    cost: 4,
    spots: 3,
    date: "27 mars",
    closesAt: "2027-03-14T22:59:00.000Z",
    image: "/images/opportunity-trial.webp",
    color: "mint",
    description:
      "Une journée pour rencontrer le staff, prendre part à une séance collective et montrer tes qualités dans le jeu. Dans cet exemple, trois profils sont retenus après examen de leur dossier.",
    criteria: [
      "18 à 23 ans",
      "Milieu central ou offensif",
      "Expérience au niveau régional",
      "Disponible pour un essai en Île-de-France",
    ],
  },
  {
    id: "opp-2",
    title: "Stage de détection sur deux jours",
    club: "Stage Performance",
    initials: "SP",
    type: "Stage",
    region: "Auvergne-Rhône-Alpes",
    city: "Lyon",
    level: "Tous niveaux",
    position: "Tous postes",
    cost: 5,
    spots: 12,
    date: "3–4 avril",
    closesAt: "2027-03-21T22:59:00.000Z",
    image: "/images/opportunity-camp.webp",
    color: "amber",
    description:
      "Deux journées de travail technique, de situations de match et de retours individuels. Cet exemple illustre un stage organisé et sélectionné par l’équipe interne.",
    criteria: [
      "16 à 21 ans",
      "Tous postes",
      "Profil joueur complété",
      "Disponible sur les deux journées",
    ],
  },
  {
    id: "opp-3",
    title: "Recherche de profils défensifs",
    club: "Union Atlantique",
    initials: "UA",
    type: "Mise en relation",
    region: "Pays de la Loire",
    city: "Nantes",
    level: "Régional 2",
    position: "Défenseur",
    cost: 2,
    spots: 2,
    date: "Avril",
    closesAt: "2027-03-17T22:59:00.000Z",
    image: "/images/football-dusk.webp",
    color: "blue",
    description:
      "Présente ton parcours à un responsable sportif à la recherche de profils défensifs. Dans cet exemple, notre équipe organise la présentation des deux dossiers retenus.",
    criteria: [
      "18 ans et plus",
      "Défenseur central ou latéral",
      "Mobilité en Pays de la Loire",
      "Parcours sportif renseigné",
    ],
  },
  {
    id: "opp-4",
    title: "Détection gardien de but",
    club: "Sporting des Alpes",
    initials: "SA",
    type: "Essai en club",
    region: "Auvergne-Rhône-Alpes",
    city: "Grenoble",
    level: "Régional 1",
    position: "Gardien",
    cost: 3,
    spots: 2,
    date: "10 avril",
    closesAt: "2027-03-24T22:59:00.000Z",
    image: "/images/opportunity-trial.webp",
    color: "violet",
    description:
      "Une séance spécifique gardien suivie d’une opposition. Le staff examine les parcours et les disponibilités avant de retenir les participants.",
    criteria: [
      "17 à 22 ans",
      "Gardien de but",
      "Expérience en compétition",
      "Disponible en région lyonnaise ou grenobloise",
    ],
  },
];
export type ContactTier = "freemium" | "classic" | "premium";
export type ContactCharacter =
  "welcome" | "coach" | "staff" | "trainer" | "scout" | "director";
export type Club = {
  id: string;
  name: string;
  initials: string;
  /** France when absent. */
  country?: string;
  region: string;
  /** Empty when the city could not be confirmed. */
  city: string;
  /** Path of the logo under /public, initials are shown without one. */
  logo?: string;
  /** « regional » or « national », set in /admin. See club-tiers.ts for a club without one. */
  tier?: string;
  /** Level of the first team, as the team writes it (« Régional 1 », « National 2 »). */
  level?: string;
  /** Youth categories the club plays in. */
  categories?: string[];
  /** An agents' agency, shown under « Agents » and never among the clubs. */
  kind?: "agency";
  /** Agency: how many players it represents. */
  players?: number;
  /** Agency: ids of the championships its players play in (see championships.ts). */
  championships?: string[];
};
export type Contact = {
  clubId: string;
  tier: ContactTier;
  character: ContactCharacter;
  channel: "phone" | "email";
  id: string;
  role: string;
  region: string;
  level: string;
  category: string;
  cost: number;
  initials: string;
  color: string;
};

// Tests run on the fixed fictional catalogue, whatever the last import produced.
const demo = process.env.NEXT_PUBLIC_CATALOGUE === "demo";
export const opportunities: Opportunity[] = demo
  ? baseOpportunities
  : [...baseOpportunities, ...exampleOpportunities];
/** Bumped each time the lists below are refilled in place (see applyOverlay): what is derived from them is rebuilt. */
export const catalogueState = { version: 0 };
export const isAgency = (club: Club) => club.kind === "agency";
const everyClub: Club[] = demo ? demoClubs : (generated.clubs as Club[]);
export const clubs: Club[] = everyClub.filter((c) => !isAgency(c));
/** Agents' agencies: added by the team in /admin, kept apart from the clubs. */
export const agencies: Club[] = everyClub.filter(isAgency);
/** The real catalogue has one price; the fictional one keeps its own, for the tests. */
export const flatPrice = !demo;
export const contacts: Contact[] = demo
  ? demoContacts
  : (generated.contacts as Contact[]).map((c) => ({ ...c, cost: CONTACT_MOVES }));
