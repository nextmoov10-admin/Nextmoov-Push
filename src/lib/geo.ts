// Map geometry shared by the build script and the opportunities map.

const LON0 = 2.5;
const LAT0 = 46.5;
const SCALE = 100;
const SQUEEZE = Math.cos((LAT0 * Math.PI) / 180);

/** Degrees to map units: equirectangular, true to scale around the middle of France. */
export function project(lon: number, lat: number): [number, number] {
  return [(lon - LON0) * SQUEEZE * SCALE, (LAT0 - lat) * SCALE];
}

/** [longitude, latitude] of the cities an opportunity can take place in. */
const cities: Record<string, [number, number]> = {
  paris: [2.35, 48.86],
  lyon: [4.84, 45.76],
  marseille: [5.37, 43.3],
  toulouse: [1.44, 43.6],
  nice: [7.27, 43.7],
  nantes: [-1.55, 47.22],
  montpellier: [3.88, 43.61],
  strasbourg: [7.75, 48.58],
  bordeaux: [-0.58, 44.84],
  lille: [3.06, 50.63],
  rennes: [-1.68, 48.11],
  reims: [4.03, 49.26],
  "saint-etienne": [4.39, 45.44],
  toulon: [5.93, 43.12],
  "le havre": [0.11, 49.49],
  grenoble: [5.72, 45.19],
  dijon: [5.04, 47.32],
  angers: [-0.55, 47.47],
  nimes: [4.36, 43.84],
  "clermont-ferrand": [3.09, 45.78],
  "le mans": [0.2, 48.0],
  "aix-en-provence": [5.45, 43.53],
  brest: [-4.49, 48.39],
  tours: [0.69, 47.39],
  amiens: [2.3, 49.89],
  limoges: [1.26, 45.83],
  annecy: [6.13, 45.9],
  perpignan: [2.9, 42.7],
  metz: [6.18, 49.12],
  besancon: [6.02, 47.24],
  orleans: [1.91, 47.9],
  rouen: [1.1, 49.44],
  mulhouse: [7.34, 47.75],
  caen: [-0.37, 49.18],
  nancy: [6.18, 48.69],
  montreuil: [2.44, 48.86],
  avignon: [4.81, 43.95],
  poitiers: [0.34, 46.58],
  pau: [-0.37, 43.3],
  "la rochelle": [-1.15, 46.16],
  lorient: [-3.37, 47.75],
  bastia: [9.45, 42.7],
  ajaccio: [8.74, 41.92],
  troyes: [4.07, 48.3],
  valence: [4.89, 44.93],
  "la roche-sur-yon": [-1.43, 46.67],
  blagnac: [1.39, 43.64],
  // Abroad
  barcelone: [2.17, 41.39],
  madrid: [-3.7, 40.42],
  seville: [-5.98, 37.39],
  bilbao: [-2.93, 43.26],
  lisbonne: [-9.14, 38.72],
  porto: [-8.61, 41.15],
  milan: [9.19, 45.46],
  turin: [7.69, 45.07],
  rome: [12.5, 41.9],
  naples: [14.27, 40.85],
  londres: [-0.13, 51.51],
  manchester: [-2.24, 53.48],
  liverpool: [-2.98, 53.41],
  birmingham: [-1.9, 52.49],
  bruxelles: [4.35, 50.85],
  liege: [5.57, 50.63],
  amsterdam: [4.9, 52.37],
  luxembourg: [6.13, 49.61],
  geneve: [6.14, 46.2],
  zurich: [8.54, 47.38],
  munich: [11.58, 48.14],
  dortmund: [7.47, 51.51],
  francfort: [8.68, 50.11],
  berlin: [13.4, 52.52],
};

export const placeKey = (name: string) =>
  name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[’']/g, "'")
    .toLowerCase()
    .trim();

/** Map point of a city, null when we do not know where it is. */
export function cityPoint(city: string): [number, number] | null {
  const found = cities[placeKey(city)];
  return found ? project(found[0], found[1]) : null;
}

/** [longitude, latitude] of the middle of each French region, for a club or a player without a known city. */
const regionCentres: Record<string, [number, number]> = {
  "ile-de-france": [2.5, 48.7],
  "centre-val de loire": [1.7, 47.5],
  "bourgogne-franche-comte": [4.8, 47.2],
  normandie: [0.1, 49.1],
  "hauts-de-france": [2.8, 50.0],
  "grand est": [5.6, 48.7],
  "pays de la loire": [-0.8, 47.5],
  bretagne: [-2.8, 48.2],
  "nouvelle-aquitaine": [0.2, 45.2],
  occitanie: [2.1, 43.7],
  "auvergne-rhone-alpes": [4.5, 45.5],
  "provence-alpes-cote d'azur": [6.0, 43.9],
  corse: [9.1, 42.2],
};

/** Map point of a place: its city when it is known, else the middle of its region. Null for neither. */
export function placePoint(city: string, region: string): [number, number] | null {
  const known = cityPoint(city);
  if (known) return known;
  const centre = regionCentres[placeKey(region)];
  return centre ? project(centre[0], centre[1]) : null;
}

/** Kilometres between two map points (the map is true to scale around France). */
export const kilometres = (a: [number, number], b: [number, number]) =>
  Math.hypot(a[0] - b[0], a[1] - b[1]) * 1.11;
