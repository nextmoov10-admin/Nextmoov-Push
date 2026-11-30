// The level a club plays at, as players look for it: regional football, national
// championships, or abroad. Abroad comes from the club's country; the rest is set by the
// team in /admin (field « Niveau visé »).
//
// First fill of 2026-11-27, from general knowledge of where each club's first team or youth
// teams have recently played. It was NOT checked against this season's tables: the team
// corrects it in the admin, where a saved club overrides this list.
export type ClubTier = "regional" | "national" | "etranger";

export const clubTierLabels: Record<ClubTier, string> = {
  regional: "Régional",
  national: "National",
  etranger: "Étranger",
};
export const clubTierIds = Object.keys(clubTierLabels) as ClubTier[];

const nationalFirstFill = new Set(
  `aj-auxerre as-saint-etienne losc-lille fc-nantes ogc-nice clermont-foot-63 rc-strasbourg-alsace ac-ajaccio
   rodez-aveyron-football pau-fc valenciennes-fc usl-dunkerque us-orleans sc-bastia fc-annecy qrm
   quevilly-rouen-metropole fc-rouen-1899 us-boulogne-cote-d-opale fc-villefranche-beaujolais
   le-puy-foot-43-auvergne us-creteil-lusitanos stade-briochin sas-epinal bergerac-perigord-fc cholet-so
   les-sables-vf fc-fleury-91 racing-besancon jura-dolois-football angouleme-charente-fc
   grand-ouest-association-lyonnaise lyon-la-duchere as-saint-priest fc-bourgoin-jallieu
   chambery-savoie-football aurillac-football-club montlucon-football saint-pryve-saint-hilaire-fc
   us-granvillaise as-beauvais-oise olympique-saint-quentin biesheim-asc fcsr-haguenau
   fc-93-bobigny-bagnolet-gagny us-chauvigny so-chatellerault thouars-foot-79 cs-feytiat limoges-football
   tarbes-pyrenees-football us-colomiers-football blagnac-fc balma-sc as-muret stade-bordelais trelissac-apfc
   istres-fc as-beziers rco-agde fc-gueugnon bourges-fc ussa-vertou evreux-fc-27
   vendee-fontenay-foot-le-poire-sur-vie`.split(/\s+/),
);

/** The level of a club. A club without one is regional: that is where most of them play. */
export function clubTier(club: { id: string; country?: string; tier?: string }): ClubTier {
  if (club.country && club.country !== "France") return "etranger";
  if (club.tier === "national" || club.tier === "regional") return club.tier;
  return nationalFirstFill.has(club.id) ? "national" : "regional";
}
