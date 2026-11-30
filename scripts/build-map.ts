// Builds the static map behind the opportunities: French regions and the
// neighbouring countries, projected and simplified into SVG paths.
// Run: node --import tsx scripts/build-map.ts
// Sources, to download into data/map/ (never in git):
//  - regions.geojson: github.com/gregoiredavid/france-geojson, regions-version-simplifiee (IGN, Licence Ouverte)
//  - countries.geojson: github.com/nvkelso/natural-earth-vector, ne_50m_admin_0_countries (public domain)
import { readFileSync, writeFileSync } from "node:fs";
import { project } from "../src/lib/geo";

type Ring = [number, number][];
type Geometry =
  | { type: "Polygon"; coordinates: Ring[] }
  | { type: "MultiPolygon"; coordinates: Ring[][] };
type Feature = { properties: Record<string, string>; geometry: Geometry };

const read = (file: string) =>
  JSON.parse(readFileSync(`data/map/${file}`, "utf8")).features as Feature[];
const polygons = (g: Geometry) => (g.type === "Polygon" ? [g.coordinates] : g.coordinates);

// Europe, from Iceland to the Black Sea and from Crete to the North Cape, in degrees.
const WEST = -25, EAST = 45, SOUTH = 33, NORTH = 72;
const inFrame = ([lon, lat]: [number, number]) =>
  lon > WEST && lon < EAST && lat > SOUTH && lat < NORTH;

/** Douglas-Peucker on projected points. */
function simplify(points: [number, number][], tolerance: number): [number, number][] {
  if (points.length < 3) return points;
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  // A ring ends where it starts: split it at the point farthest from that start.
  let far = 0, farthest = 0;
  points.forEach(([x, y], i) => {
    const d = Math.hypot(x - points[0][0], y - points[0][1]);
    if (d > farthest) { farthest = d; far = i; }
  });
  keep[far] = 1;
  const stack: [number, number][] = [[0, far], [far, points.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    const [ax, ay] = points[a];
    const [bx, by] = points[b];
    const dx = bx - ax, dy = by - ay;
    const length = Math.hypot(dx, dy) || 1;
    let worst = 0, index = -1;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs(dy * (points[i][0] - ax) - dx * (points[i][1] - ay)) / length;
      if (d > worst) { worst = d; index = i; }
    }
    if (worst > tolerance && index > 0) {
      keep[index] = 1;
      stack.push([a, index], [index, b]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

function path(geometry: Geometry, tolerance: number, minArea: number, clip: boolean) {
  let d = "";
  let west = Infinity, east = -Infinity, north = Infinity, south = -Infinity;
  for (const polygon of polygons(geometry)) {
    const outer = polygon[0];
    if (clip && !outer.some(inFrame)) continue;
    const ring = simplify(outer.map(([lon, lat]) => project(lon, lat)), tolerance).map(
      ([x, y]) => [Math.round(x), Math.round(y)] as [number, number],
    );
    let area = 0;
    for (let i = 0; i < ring.length - 1; i++)
      area += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
    if (ring.length < 4 || Math.abs(area) / 2 < minArea) continue;
    let [px, py] = ring[0];
    d += `M${px} ${py}`;
    for (const [x, y] of ring.slice(1, -1)) {
      d += `l${x - px} ${y - py}`;
      [px, py] = [x, y];
    }
    d += "z";
    for (const [x, y] of ring) {
      west = Math.min(west, x); east = Math.max(east, x);
      north = Math.min(north, y); south = Math.max(south, y);
    }
  }
  return { d, box: [west, north, east, south] };
}

const regions = read("regions.geojson")
  // Metropolitan France only: overseas regions have codes 01 to 06.
  .filter((f) => Number(f.properties.code) > 10)
  .map((f) => {
    const { d, box } = path(f.geometry, 1.2, 4, false);
    return { name: f.properties.nom, d, box };
  });

const countries = read("countries.geojson")
  .filter((f) => f.properties.ADM0_A3 !== "FRA")
  .map((f) => ({ id: f.properties.ADM0_A3, ...path(f.geometry, 2.5, 30, true) }))
  .filter((c) => c.d)
  .map(({ id, d }) => ({ id, d }));

const [x0, y0] = project(WEST, NORTH);
const [x1, y1] = project(EAST, SOUTH);
const out = {
  frame: [Math.round(x0), Math.round(y0), Math.round(x1), Math.round(y1)],
  regions,
  countries,
};
writeFileSync("src/lib/map.generated.json", JSON.stringify(out));
console.log(
  `${regions.length} régions, ${countries.length} pays, ${Math.round(JSON.stringify(out).length / 1024)} Ko`,
);
