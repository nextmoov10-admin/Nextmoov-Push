import type { DemoState } from "./demo";

export type CardStyle = "volt" | "carbon" | "ice";
export type MissionId = "intro" | "favorite" | "cv" | "guide";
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
export const missionDefinitions = [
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
export function careerXp(career: CareerState) {
  return missionDefinitions.reduce(
    (total, m) => total + (career.claimed.includes(m.id) ? m.xp : 0),
    0,
  );
}
export function careerLevel(xp: number) {
  return {
    number: Math.min(4, Math.floor(xp / 100) + 1),
    title:
      xp >= 300
        ? "Prêt pour la suite"
        : xp >= 200
          ? "En pleine préparation"
          : xp >= 100
            ? "En mouvement"
            : "Le coup d’envoi",
    next: xp >= 300 ? 300 : (Math.floor(xp / 100) + 1) * 100,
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
  }
}
