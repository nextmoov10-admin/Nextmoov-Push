// What a visitor chose on the public path, kept through sign-up so the app opens where they were.
export type PathIntent = {
  category: string;
  club: string;
  contact: string;
  position: string;
  level: string;
  goal: string;
};

const key = "nextmove.path.intent";
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

export function savePathIntent(intent: PathIntent) {
  try {
    localStorage.setItem(key, JSON.stringify({ ...intent, at: Date.now() }));
  } catch {}
}

/** The club to open after sign-up, read once. Null when nothing recent was chosen. */
export function takePathClub(): string | null {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? "null") as (PathIntent & { at?: number }) | null;
    if (!saved || Date.now() - (saved.at ?? 0) > MAX_AGE_MS) return null;
    localStorage.setItem(key, JSON.stringify({ ...saved, club: "" }));
    return typeof saved.club === "string" && /^[a-z0-9][a-z0-9-]{0,63}$/.test(saved.club)
      ? saved.club
      : null;
  } catch {
    return null;
  }
}

/** The three answers of the public path, when they are recent. */
export function readPathAnswers(): { position: string; level: string; goal: string } | null {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? "null") as (PathIntent & { at?: number }) | null;
    if (!saved || Date.now() - (saved.at ?? 0) > MAX_AGE_MS) return null;
    const text = (v: unknown) => (typeof v === "string" ? v.slice(0, 60) : "");
    const answers = { position: text(saved.position), level: text(saved.level), goal: text(saved.goal) };
    return Object.values(answers).some(Boolean) ? answers : null;
  } catch {
    return null;
  }
}

/** The three questions of the onboarding, on the public path and at a direct sign-up alike. */
export const pathQuestions = [
  { id: "position", title: "Tu joues à quel poste ?", options: ["Gardien", "Défenseur", "Milieu", "Attaquant"] },
  {
    id: "level",
    title: "Ton niveau aujourd’hui ?",
    options: ["District", "Départemental", "Régional", "National"],
  },
  {
    id: "goal",
    title: "Qu’est-ce que tu vises cette saison ?",
    options: ["Une division au-dessus", "Le plus haut possible", "Un centre de formation"],
  },
] as const;
