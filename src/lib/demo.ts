import {
  initialCareer,
  careerXp,
  missionDefinitions,
  missionReady,
  type CareerState,
  type CardStyle,
  type MissionId,
} from "./career";
export type View =
  | "dashboard"
  | "opportunities"
  | "network"
  | "profile"
  | "journey"
  | "guides"
  | "favorites";
export type Profile = {
  firstName: string;
  lastName: string;
  age: string;
  position: string;
  secondary: string;
  region: string;
  city: string;
  club: string;
  level: string;
  foot: string;
  height: string;
  bio: string;
  goal: string;
  matches: string;
  goals: string;
  assists: string;
  video: string;
};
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
  closing: string;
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
    closing: "Dans 5 jours",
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
    closing: "Dans 12 jours",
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
    closing: "Dans 8 jours",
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
    closing: "Dans 15 jours",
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
export type Contact = {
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
    role: "Secrétariat sportif",
    region: "Île-de-France",
    level: "Régional 2",
    category: "Toutes catégories",
    cost: 5,
    initials: "SS",
    color: "violet",
  },
  {
    id: "contact-5",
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
    role: "Directeur sportif",
    region: "Occitanie",
    level: "Régional 1",
    category: "Seniors",
    cost: 25,
    initials: "DS",
    color: "blue",
  },
];
export const regions = [
  "Île-de-France",
  "Auvergne-Rhône-Alpes",
  "Bretagne",
  "Pays de la Loire",
  "Occitanie",
  "Nouvelle-Aquitaine",
  "Hauts-de-France",
  "Grand Est",
  "Normandie",
  "Centre-Val de Loire",
  "Bourgogne-Franche-Comté",
  "Provence-Alpes-Côte d’Azur",
  "Corse",
];
export const positions = [
  "Milieu central",
  "Milieu offensif",
  "Milieu défensif",
  "Attaquant",
  "Ailier",
  "Défenseur central",
  "Latéral",
  "Gardien",
];
export const defaultProfile: Profile = {
  firstName: "Alex",
  lastName: "Martin",
  age: "19",
  position: "Milieu central",
  secondary: "Milieu offensif",
  region: "Île-de-France",
  city: "Paris",
  club: "FC des Rives",
  level: "Régional 2",
  foot: "Droit",
  height: "178",
  bio: "",
  goal: "Passer au niveau supérieur",
  matches: "18",
  goals: "4",
  assists: "7",
  video: "",
};
export type Transaction = {
  id: string;
  label: string;
  amount: number;
  date: string;
};
export type DemoState = {
  version: 1;
  profile: Profile;
  credits: number;
  favorites: string[];
  applications: string[];
  unlocked: string[];
  contacted: string[];
  ledger: Transaction[];
  onboarded: boolean;
  career: CareerState;
};
export const initialState: DemoState = {
  version: 1,
  profile: defaultProfile,
  credits: 80,
  favorites: [],
  applications: [],
  unlocked: [],
  contacted: [],
  ledger: [],
  onboarded: false,
  career: initialCareer,
};
export function completion(p: Profile) {
  const fields = [
    p.firstName,
    p.lastName,
    p.age,
    p.position,
    p.region,
    p.club,
    p.level,
    p.bio,
    p.video,
    p.goal,
  ];
  return Math.round(
    (fields.filter((v) => v.trim()).length / fields.length) * 100,
  );
}
export type Action =
  | { type: "claim-mission"; id: MissionId }
  | { type: "cv-exported" }
  | { type: "read-guide"; id: string }
  | { type: "card-style"; style: CardStyle }
  | { type: "profile"; profile: Profile }
  | { type: "favorite"; id: string }
  | { type: "apply"; id: string }
  | { type: "unlock"; id: string }
  | { type: "topup" }
  | { type: "contacted"; id: string }
  | { type: "reset" };
export function reducer(state: DemoState, action: Action): DemoState {
  if (action.type === "reset") return structuredClone(initialState);
  if (action.type === "claim-mission") {
    if (
      !missionDefinitions.some((m) => m.id === action.id) ||
      state.career.claimed.includes(action.id) ||
      !missionReady(state, action.id)
    )
      return state;
    return {
      ...state,
      career: {
        ...state.career,
        claimed: [...state.career.claimed, action.id],
      },
    };
  }
  if (action.type === "cv-exported")
    return { ...state, career: { ...state.career, cvExported: true } };
  if (action.type === "read-guide") {
    if (
      !guides.some((g) => g.id === action.id) ||
      state.career.guidesRead.includes(action.id)
    )
      return state;
    return {
      ...state,
      career: {
        ...state.career,
        guidesRead: [...state.career.guidesRead, action.id],
      },
    };
  }
  if (action.type === "card-style") {
    if (
      !["volt", "carbon", "ice"].includes(action.style) ||
      (action.style === "ice" && careerXp(state.career) < 200)
    )
      return state;
    return { ...state, career: { ...state.career, cardStyle: action.style } };
  }
  if (action.type === "profile")
    return { ...state, profile: action.profile, onboarded: true };
  if (action.type === "favorite")
    return {
      ...state,
      favorites: state.favorites.includes(action.id)
        ? state.favorites.filter((id) => id !== action.id)
        : [...state.favorites, action.id],
    };
  if (action.type === "contacted")
    return {
      ...state,
      contacted: state.contacted.includes(action.id)
        ? state.contacted.filter((id) => id !== action.id)
        : [...state.contacted, action.id],
    };
  if (action.type === "topup")
    return {
      ...state,
      credits: state.credits + 50,
      ledger: [
        {
          id: crypto.randomUUID(),
          label: "Recharge de démonstration",
          amount: 50,
          date: new Date().toISOString(),
        },
        ...state.ledger,
      ],
    };
  const item =
    action.type === "apply"
      ? opportunities.find((o) => o.id === action.id)
      : contacts.find((c) => c.id === action.id);
  const list = action.type === "apply" ? state.applications : state.unlocked;
  if (!item || list.includes(item.id) || state.credits < item.cost)
    return state;
  return {
    ...state,
    credits: state.credits - item.cost,
    [action.type === "apply" ? "applications" : "unlocked"]: [...list, item.id],
    ledger: [
      {
        id: crypto.randomUUID(),
        label:
          action.type === "apply"
            ? `Candidature · ${(item as Opportunity).club}`
            : `Contact · ${(item as Contact).role}`,
        amount: -item.cost,
        date: new Date().toISOString(),
      },
      ...state.ledger,
    ],
  };
}
export function parseSaved(value: string | null): DemoState | null {
  if (!value) return null;
  try {
    const s = JSON.parse(value);
    if (
      s.version !== 1 ||
      !s.profile ||
      !Number.isSafeInteger(s.credits) ||
      s.credits < 0 ||
      typeof s.onboarded !== "boolean"
    )
      return null;
    if (
      !Object.keys(defaultProfile).every(
        (k) => typeof s.profile[k] === "string",
      )
    )
      return null;
    if (
      !["favorites", "applications", "unlocked", "contacted"].every(
        (k) =>
          Array.isArray(s[k]) &&
          s[k].every((x: unknown) => typeof x === "string"),
      )
    )
      return null;
    if (
      !Array.isArray(s.ledger) ||
      !s.ledger.every(
        (t: Transaction) =>
          typeof t.id === "string" &&
          typeof t.label === "string" &&
          Number.isFinite(t.amount) &&
          typeof t.date === "string",
      )
    )
      return null;
    if (s.career === undefined) s.career = structuredClone(initialCareer);
    const c = s.career;
    if (
      !c ||
      typeof c.cvExported !== "boolean" ||
      !Array.isArray(c.claimed) ||
      !c.claimed.every((id: unknown) =>
        missionDefinitions.some((m) => m.id === id),
      ) ||
      new Set(c.claimed).size !== c.claimed.length ||
      !Array.isArray(c.guidesRead) ||
      !c.guidesRead.every((id: unknown) => guides.some((g) => g.id === id)) ||
      !["volt", "carbon", "ice"].includes(c.cardStyle)
    )
      return null;
    if (c.cardStyle === "ice" && careerXp(c) < 200) c.cardStyle = "volt";
    return s as DemoState;
  } catch {
    return null;
  }
}
export const guides = [
  {
    id: "message",
    tag: "PRISE DE CONTACT",
    title: "Le premier message qui donne envie de te répondre.",
    duration: "4 min",
    color: "mint",
    intro: "Quelques lignes bien choisies peuvent ouvrir une conversation.",
    paragraphs: [
      "Commence par une présentation courte : ton prénom, ton âge, ton poste et ton niveau actuel. Explique ensuite pourquoi tu contactes cet interlocuteur en particulier.",
      "Ajoute un lien vers ton CV et, si tu en as une, une vidéo courte dans laquelle tu es clairement identifiable. Reste factuel : décris ton expérience et ta disponibilité.",
      "Termine par une question simple : « Seriez-vous disponible pour échanger sur les besoins de votre équipe pour la prochaine saison ? » Un message précis est plus facile à traiter qu’une demande générale.",
      "Exemple à adapter : Bonjour, je m’appelle Alex, j’ai 19 ans et j’évolue au poste de milieu central en Régional 2. Je recherche un projet pour progresser. Puis-je vous transmettre mon profil pour votre prochain recrutement ?",
    ],
  },
  {
    id: "cv",
    tag: "PROFIL & VISIBILITÉ",
    title: "Un CV de joueur clair, en une seule page.",
    duration: "3 min",
    color: "blue",
    intro: "Fais ressortir les informations utiles à un coach.",
    paragraphs: [
      "Présente ton poste, ton pied fort, ta catégorie, ton club actuel et ta disponibilité. Place ces informations en haut de la page.",
      "Pour chaque saison, indique le club, le niveau et les statistiques que tu peux justifier. Une information fiable vaut mieux qu’un chiffre flatteur.",
      "Ajoute un lien vers tes séquences de match et une manière de te joindre. Relis ton document sur téléphone avant de l’envoyer.",
    ],
  },
  {
    id: "trial",
    tag: "PRÉPARER UN ESSAI",
    title: "Le jour J commence bien avant le coup d’envoi.",
    duration: "5 min",
    color: "amber",
    intro: "Prépare ton organisation pour arriver disponible et concentré.",
    paragraphs: [
      "Confirme le lieu, l’horaire et le matériel attendu avec l’organisateur. Prévois ton trajet et une marge pour arriver à l’heure.",
      "Prépare une présentation simple de ton parcours. Écoute les consignes du staff et concentre-toi sur ce que tu sais faire dans ton poste.",
      "Après l’essai, remercie ton interlocuteur et demande quelle sera la prochaine étape. Note la date de retour annoncée dans ton suivi de démarches.",
    ],
  },
];
