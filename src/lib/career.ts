import type { DemoState } from "./demo";
import { contacts, opportunities } from "./catalogue";

export type CardStyle = "volt" | "carbon" | "ice";
export type MissionId =
  "intro" | "favorite" | "cv" | "guide" | "application" | "outreach";
export type CareerState = {
  claimed: MissionId[];
  cvExported: boolean;
  guidesRead: string[];
  cardStyle: CardStyle;
};
export const initialCareer: CareerState = {
  claimed: [],
  cvExported: false,
  guidesRead: [],
  cardStyle: "volt",
};
export const preparationMissions = [
  {
    id: "intro",
    title: "Fais les présentations",
    description: "Ajoute quelques mots sur ton parcours.",
    xp: 100,
    action: "Compléter",
    icon: "profile",
  },
  {
    id: "favorite",
    title: "Repère ton prochain défi",
    description: "Enregistre une opportunité en favori.",
    xp: 50,
    action: "Explorer",
    icon: "favorite",
  },
  {
    id: "cv",
    title: "Prépare ta carte de visite",
    description: "Télécharge ton CV de joueur.",
    xp: 75,
    action: "Créer mon CV",
    icon: "cv",
  },
  {
    id: "guide",
    title: "Entre dans le vestiaire",
    description: "Lis un guide et marque-le comme terminé.",
    xp: 75,
    action: "Lire le guide",
    icon: "guide",
  },
] as const;
export const actionMissions = [
  {
    id: "application",
    title: "Fais entrer ton profil en jeu",
    description:
      "Choisis une opportunité adaptée et envoie ta première candidature.",
    xp: 100,
    action: "Trouver une opportunité",
    costNote: "Candidature en Moves · tarif indiqué sur l’offre",
    icon: "opportunity",
  },
  {
    id: "outreach",
    title: "Lance la première discussion",
    description:
      "Contacte un interlocuteur du réseau, puis marque-le « Contacté » dans tes démarches.",
    xp: 150,
    action: "Choisir un contact",
    costNote: "Coordonnées en Moves · tes contacts acquis restent accessibles",
    icon: "contact",
  },
] as const;
export const missionDefinitions = [...preparationMissions, ...actionMissions];
export const maxCareerXp = missionDefinitions.reduce((sum, m) => sum + m.xp, 0);

export function preparationXp(career: CareerState) {
  return preparationMissions.reduce(
    (sum, m) => sum + (career.claimed.includes(m.id) ? m.xp : 0),
    0,
  );
}
export function careerXp(career: CareerState) {
  return missionDefinitions.reduce(
    (total, m) => total + (career.claimed.includes(m.id) ? m.xp : 0),
    0,
  );
}
export function careerLevel(xp: number) {
  const bounded = Math.min(maxCareerXp, Math.max(0, xp));
  const number = Math.floor(bounded / 100) + 1;
  return {
    number,
    title: [
      "Le coup d’envoi",
      "En mouvement",
      "En pleine préparation",
      "Sur le terrain",
      "Le jeu s’ouvre",
      "À toi de continuer",
    ][number - 1],
    next: Math.min(maxCareerXp, number * 100),
  };
}
export function missionReady(state: DemoState, id: MissionId) {
  switch (id) {
    case "intro":
      return Boolean(state.profile.bio.trim());
    case "favorite":
      return state.favorites.length > 0;
    case "cv":
      return state.career.cvExported;
    case "guide":
      return state.career.guidesRead.length > 0;
    case "application":
      return state.applications.some((id) =>
        opportunities.some((o) => o.id === id),
      );
    case "outreach":
      return state.contacted.some(
        (id) =>
          state.unlocked.includes(id) && contacts.some((c) => c.id === id),
      );
  }
}
