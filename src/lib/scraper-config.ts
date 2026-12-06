/** Positions that the scraper can search for. */
export const SCRAPER_POSITIONS = [
  "Gardien de but",
  "Défenseur central",
  "Latéral droit",
  "Latéral gauche",
  "Milieu défensif",
  "Milieu central",
  "Milieu offensif",
  "Ailier droit",
  "Ailier gauche",
  "Attaquant",
] as const;

/** Age categories that the scraper can search for. */
export const SCRAPER_AGE_CATEGORIES = [
  "U9", "U10", "U11", "U12", "U13", "U14", "U15", "U16",
  "U17", "U18", "U19", "U20", "U21", "U22", "U23", "Senior",
] as const;
