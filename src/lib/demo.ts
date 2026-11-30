import {
  contacts,
  opportunities,
  type Contact,
  type Opportunity,
} from "./catalogue";
export { contacts, opportunities } from "./catalogue";
export type { Contact, Opportunity } from "./catalogue";
import {
  initialCareer,
  careerXp,
  activityXp,
  legacyMissionXp,
  type CareerState,
  type CardStyle,
} from "./career";
import { opportunityTiming } from "./opportunity-time";
export type View =
  | "dashboard"
  | "opportunities"
  | "network"
  | "profile"
  | "journey"
  | "guides";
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
  photo: string;
};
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
/** Levels and goals a player picks from, in the profile and in the first questions. */
export const levels = [
  "Départemental",
  "Régional 3",
  "Régional 2",
  "Régional 1",
  "National U17",
  "National U19",
  "National 2",
  "National 1",
  "Ligue 3",
  "Sans club",
];
export const goals = [
  "Passer au niveau supérieur",
  "Trouver un nouveau club",
  "Reprendre la compétition",
  "Découvrir un championnat étranger",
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
  photo: "",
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
  credits: 20,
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
  | { type: "read-guide"; id: string }
  | { type: "card-style"; style: CardStyle }
  /** What the server knows of the Vestiaire, read on another device. */
  | { type: "career-sync"; career: { xp: number; guidesRead: string[]; cardStyle: string } }
  | { type: "profile"; profile: Profile }
  | { type: "favorite"; id: string }
  | { type: "apply"; id: string }
  | { type: "unlock"; id: string }
  | { type: "topup" }
  | { type: "contacted"; id: string; owned?: boolean }
  | { type: "server-spend"; item: "contact" | "application"; cost: number }
  | { type: "reset" };
export function reducer(
  state: DemoState,
  action: Action,
  now = Date.now(),
): DemoState {
  if (action.type === "reset") return structuredClone(initialState);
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
        xp: state.career.xp + activityXp.guide,
      },
    };
  }
  if (action.type === "career-sync") {
    const read = [...new Set([...state.career.guidesRead, ...action.career.guidesRead.filter((id) => guides.some((g) => g.id === id))])];
    const xp = Math.max(state.career.xp, action.career.xp);
    if (read.length === state.career.guidesRead.length && xp === state.career.xp) return state;
    return { ...state, career: { ...state.career, guidesRead: read, xp } };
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
  if (action.type === "contacted") {
    if (
      (!action.owned && !state.unlocked.includes(action.id)) ||
      !contacts.some((c) => c.id === action.id)
    )
      return state;
    return {
      ...state,
      contacted: state.contacted.includes(action.id)
        ? state.contacted.filter((id) => id !== action.id)
        : [...state.contacted, action.id],
    };
  }
  // Moves live on the server for a signed-in player; XP stays local for now.
  if (action.type === "server-spend")
    return {
      ...state,
      career: {
        ...state.career,
        xp:
          state.career.xp +
          (action.item === "application"
            ? activityXp.application
            : action.cost > 0
              ? activityXp.contact
              : 0),
      },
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
  if (
    action.type === "apply" &&
    opportunityTiming((item as Opportunity).closesAt, now).closed
  )
    return state;
  return {
    ...state,
    credits: state.credits - item.cost,
    career: {
      ...state.career,
      xp:
        state.career.xp +
        (action.type === "apply"
          ? activityXp.application
          : item.cost > 0
            ? activityXp.contact
            : 0),
    },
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
    // Older prototypes have no portrait. Discard invalid images, not saved progress.
    if (
      typeof s.profile.photo !== "string" ||
      s.profile.photo.length > 400_000 ||
      !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(s.profile.photo)
    )
      s.profile.photo = "";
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
    const c = s.career;
    if (
      c !== undefined &&
      (!c ||
        !Array.isArray(c.guidesRead) ||
        // A guide the team removed must not cost the player their progress.
        !c.guidesRead.every((id: unknown) => typeof id === "string") ||
        !["volt", "carbon", "ice"].includes(c.cardStyle))
    )
      return null;
    if (c?.version === 2) {
      if (!Number.isSafeInteger(c.xp) || c.xp < 0) return null;
      s.career = {
        version: 2,
        xp: c.xp,
        guidesRead: [...new Set(c.guidesRead)],
        cardStyle: c.cardStyle,
      };
    } else {
      if (
        c &&
        (c.version !== undefined ||
          typeof c.cvExported !== "boolean" ||
          !Array.isArray(c.claimed) ||
          !c.claimed.every(
            (id: unknown) =>
              typeof id === "string" && Object.hasOwn(legacyMissionXp, id),
          ) ||
          new Set(c.claimed).size !== c.claimed.length)
      )
        return null;
      const guidesRead = [...new Set<string>(c?.guidesRead ?? [])];
      const earned =
        new Set(
          s.applications.filter((id: string) =>
            opportunities.some((o) => o.id === id),
          ),
        ).size *
          activityXp.application +
        new Set(
          s.unlocked.filter((id: string) =>
            contacts.some((contact) => contact.id === id && contact.cost > 0),
          ),
        ).size *
          activityXp.contact +
        guidesRead.length * activityXp.guide;
      const legacyEarned = (c?.claimed ?? []).reduce(
        (sum: number, id: string) => sum + legacyMissionXp[id],
        0,
      );
      // Preserve earned points without counting both old missions and their actions.
      s.career = {
        version: 2,
        xp: Math.max(earned, legacyEarned),
        guidesRead,
        cardStyle: c?.cardStyle ?? "volt",
      };
    }
    if (s.career.cardStyle === "ice" && careerXp(s.career) < 200)
      s.career.cardStyle = "volt";
    return s as DemoState;
  } catch {
    return null;
  }
}
export const guideCategories = [
  { id: "mental", label: "Mental", tagline: "Prépare ton esprit" },
  { id: "physique", label: "Physique", tagline: "Progresse plus fort" },
  { id: "technique", label: "Technique", tagline: "Perfectionne ton jeu" },
  { id: "nutrition", label: "Nutrition", tagline: "Prends soin de toi" },
  { id: "tactique", label: "Tactique", tagline: "Comprends le jeu" },
  { id: "demarches", label: "Démarches", tagline: "Fais-toi connaître" },
] as const;
export type GuideCategory = (typeof guideCategories)[number]["id"];
export const guides: {
  id: string;
  tag: string;
  category: GuideCategory;
  title: string;
  duration: string;
  color: string;
  intro: string;
}[] = [
  {
    id: "message",
    tag: "PRISE DE CONTACT",
    category: "demarches",
    title: "Le premier message qui donne envie de te répondre.",
    duration: "4 min",
    color: "mint",
    intro: "Quelques lignes bien choisies peuvent ouvrir une conversation.",
  },
  {
    id: "cv",
    tag: "PROFIL & VISIBILITÉ",
    category: "demarches",
    title: "Un CV de joueur clair, en une seule page.",
    duration: "3 min",
    color: "blue",
    intro: "Fais ressortir les informations utiles à un coach.",
  },
  {
    id: "trial",
    tag: "PRÉPARER UN ESSAI",
    category: "mental",
    title: "Le jour J commence bien avant le coup d’envoi.",
    duration: "5 min",
    color: "amber",
    intro: "Prépare ton organisation pour arriver disponible et concentré.",
  },
  {
    id: "kit",
    tag: "ÉQUIPEMENT",
    category: "physique",
    title: "Bien choisir sa tenue pour performer.",
    duration: "3 min",
    color: "mint",
    intro: "Une tenue à ta taille et adaptée à la météo te laisse jouer sans y penser.",
  },
  {
    id: "mindset",
    tag: "MENTAL",
    category: "mental",
    title: "Garder le bon état d’esprit, même sans réponse.",
    duration: "4 min",
    color: "violet",
    intro: "Les silences et les refus font partie du parcours. Voici comment rester régulier.",
  },
  {
    id: "fuel",
    tag: "NUTRITION",
    category: "nutrition",
    title: "Bien manger et bien boire avant un match.",
    duration: "4 min",
    color: "amber",
    intro: "Des repères simples pour arriver avec de l’énergie, sans régime compliqué.",
  },
  {
    id: "freedom",
    tag: "TECHNIQUE",
    category: "technique",
    title: "Jouer libéré le jour d’un essai.",
    duration: "3 min",
    color: "blue",
    intro: "Montre ce que tu sais faire, simplement, dès les premières minutes.",
  },
  {
    id: "boots",
    tag: "ÉQUIPEMENT",
    category: "physique",
    title: "Choisir les bons crampons selon le terrain.",
    duration: "3 min",
    color: "mint",
    intro: "Le bon appui dépend de la surface. Trois repères pour ne pas glisser.",
  },
];
