// Fictional editorial catalogue for the prototype. Closing dates are fixed.
export type Opportunity = {
  id: string;
  title: string;
  club: string;
  initials: string;
  type: "Essai en club" | "Stage" | "Mise en relation";
  region: string;
  city: string;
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
export const opportunities: Opportunity[] = [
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
    cost: 25,
    spots: 3,
    date: "7 novembre",
    closesAt: "2026-10-28T22:59:00.000Z",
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
    cost: 40,
    spots: 12,
    date: "14–15 novembre",
    closesAt: "2026-11-04T22:59:00.000Z",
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
    cost: 15,
    spots: 2,
    date: "Novembre",
    closesAt: "2026-10-31T22:59:00.000Z",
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
    cost: 20,
    spots: 2,
    date: "21 novembre",
    closesAt: "2026-11-07T22:59:00.000Z",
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
export type Contact = {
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
export const contacts: Contact[] = [
  {
    id: "contact-1",
    tier: "premium",
    character: "coach",
    channel: "phone",
    role: "Entraîneur principal",
    region: "Île-de-France",
    level: "Régional 1",
    category: "Seniors",
    cost: 20,
    initials: "EP",
    color: "mint",
  },
  {
    id: "contact-2",
    tier: "premium",
    character: "scout",
    channel: "phone",
    role: "Responsable du recrutement",
    region: "Auvergne-Rhône-Alpes",
    level: "National U19",
    category: "U19",
    cost: 30,
    initials: "RR",
    color: "amber",
  },
  {
    id: "contact-3",
    tier: "classic",
    character: "coach",
    channel: "phone",
    role: "Responsable de catégorie",
    region: "Pays de la Loire",
    level: "Régional 1",
    category: "U18",
    cost: 15,
    initials: "RC",
    color: "blue",
  },
  {
    id: "contact-4",
    tier: "freemium",
    character: "welcome",
    channel: "email",
    role: "Secrétariat sportif",
    region: "Île-de-France",
    level: "Régional 2",
    category: "Toutes catégories",
    cost: 0,
    initials: "SS",
    color: "violet",
  },
  {
    id: "contact-5",
    tier: "premium",
    character: "staff",
    channel: "phone",
    role: "Entraîneur adjoint",
    region: "Bretagne",
    level: "Régional 1",
    category: "Seniors",
    cost: 15,
    initials: "EA",
    color: "mint",
  },
  {
    id: "contact-6",
    tier: "premium",
    character: "director",
    channel: "phone",
    role: "Directeur sportif",
    region: "Occitanie",
    level: "Régional 1",
    category: "Seniors",
    cost: 25,
    initials: "DS",
    color: "blue",
  },
  {
    id: "contact-7",
    tier: "classic",
    character: "scout",
    channel: "email",
    role: "Cellule de recrutement",
    region: "Île-de-France",
    level: "Régional 1",
    category: "Seniors",
    cost: 10,
    initials: "CR",
    color: "blue",
  },
  {
    id: "contact-8",
    tier: "classic",
    character: "trainer",
    channel: "email",
    role: "Préparateur physique",
    region: "Auvergne-Rhône-Alpes",
    level: "National U19",
    category: "U19",
    cost: 10,
    initials: "PP",
    color: "mint",
  },
  {
    id: "contact-9",
    tier: "classic",
    character: "director",
    channel: "email",
    role: "Agent sportif",
    region: "Occitanie",
    level: "Régional 1",
    category: "Seniors",
    cost: 15,
    initials: "AS",
    color: "blue",
  },
  {
    id: "contact-10",
    tier: "freemium",
    character: "welcome",
    channel: "phone",
    role: "Secrétariat du club",
    region: "Pays de la Loire",
    level: "Régional 1",
    category: "Toutes catégories",
    cost: 0,
    initials: "SC",
    color: "violet",
  },
];
