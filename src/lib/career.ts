export type CardStyle = "volt" | "carbon" | "ice";

// Prototype rates, independent of the price in Moves. Server-side accounting
// will replace browser state when real purchases and course tracking exist.
export const activityXp = { application: 100, contact: 50, guide: 50 } as const;
export type CareerState = {
  version: 2;
  xp: number;
  guidesRead: string[];
  cardStyle: CardStyle;
};
export const initialCareer: CareerState = {
  version: 2,
  xp: 0,
  guidesRead: [],
  cardStyle: "volt",
};
export function careerXp(career: CareerState) {
  return career.xp;
}
export function careerLevel(xp: number) {
  const number = Math.floor(Math.max(0, xp) / 100) + 1;
  return { number, title: "Ton activité NEXT MOVE", next: number * 100 };
}

// Only used to migrate old browser saves; these missions are no longer offered.
export const legacyMissionXp: Record<string, number> = {
  intro: 100,
  favorite: 50,
  cv: 75,
  guide: 75,
  application: 100,
  outreach: 150,
};
