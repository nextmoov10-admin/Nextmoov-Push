// Championships an agency's players play in, shown as badges on its card and its page.
export const championships = [
  { id: "ligue-1", label: "Ligue 1", short: "L1" },
  { id: "ligue-2", label: "Ligue 2", short: "L2" },
  // Names of the 2026 reform. The badges kept on file are the former ones (National, N2, N3):
  // these three are shown by their short name until the new official badges are added.
  { id: "national", label: "Ligue 3", short: "L3" },
  { id: "national-2", label: "National 1", short: "N1" },
  { id: "national-3", label: "National 2", short: "N2" },
  { id: "regional-1", label: "Régional 1", short: "R1" },
  { id: "u19-national", label: "U19 National", short: "U19" },
  { id: "u17-national", label: "U17 National", short: "U17", image: "/images/championnats/u17-national.webp" },
  { id: "etranger", label: "Étranger", short: "INT" },
] as const satisfies readonly { id: string; label: string; short: string; image?: string }[];

export type Championship = { id: string; label: string; short: string; image?: string };
export const championshipIds: string[] = championships.map((c) => c.id);
/** The championships of a list of ids, in the order of the ladder; unknown ids are dropped. */
export const championshipsOf = (ids: string[] | undefined): Championship[] =>
  championships.filter((c) => ids?.includes(c.id));
