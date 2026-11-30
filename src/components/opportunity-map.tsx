"use client";
import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Bookmark,
  CalendarClock,
  ChartNoAxesColumn,
  Check,
  ChevronLeft,
  ChevronRight,
  LocateFixed,
  MapPin,
  Minus,
  Plus,
  Trophy,
} from "lucide-react";
import type { Opportunity } from "@/lib/demo";
import { cityPoint, placeKey, project } from "@/lib/geo";
import map from "@/lib/map.generated.json";
import { formatClosing, opportunityTiming } from "@/lib/opportunity-time";

type Box = [number, number, number, number];
type View = { cx: number; cy: number; zoom: number };

const regions = map.regions as { name: string; d: string; box: Box }[];
// Europe at a glance: from Lisbon and Dublin to Istanbul, from Seville to Edinburgh and Stockholm.
const [homeWest, homeNorth] = project(-16, 60.5);
const [homeEast, homeSouth] = project(30, 35.5);
const home: View = { cx: (homeWest + homeEast) / 2, cy: (homeNorth + homeSouth) / 2, zoom: 1 };
const MIN_ZOOM = 0.75;
const MAX_ZOOM = 10;
/** Width the detail panel takes over the map on a wide screen. */
const PANEL = 432;
const WIDE = 880;
const regionOf = (name: string) => regions.find((r) => placeKey(r.name) === placeKey(name));
const neighbours: [string, number, number][] = [
  ["France", 2.4, 46.9],
  ["Royaume-Uni", -1.6, 52.6],
  ["Irlande", -8, 53.2],
  ["Espagne", -3.6, 40.6],
  ["Portugal", -8.1, 39.8],
  ["Italie", 11.9, 43.6],
  ["Allemagne", 10.2, 50.9],
  ["Suisse", 8.1, 46.8],
  ["Belgique", 4.6, 50.6],
  ["Pays-Bas", 5.6, 52.3],
  ["Autriche", 14.1, 47.5],
  ["Danemark", 9.3, 56],
  ["Norvège", 8.6, 60.6],
  ["Suède", 15.3, 59.6],
  ["Pologne", 19.3, 52.1],
  ["Tchéquie", 15.3, 49.8],
  ["Hongrie", 19.4, 47],
  ["Roumanie", 25, 45.9],
  ["Croatie", 16.4, 45.4],
  ["Serbie", 20.8, 44],
  ["Bulgarie", 25.2, 42.7],
  ["Grèce", 22, 39.5],
  ["Turquie", 29.5, 39.6],
  ["Ukraine", 30.5, 49.2],
];

/** Where an opportunity takes place: its city, else the middle of its region. */
function placeOf(opp: Opportunity): [number, number] | null {
  const city = cityPoint(opp.city);
  if (city) return city;
  const region = regionOf(opp.region);
  return region ? [(region.box[0] + region.box[2]) / 2, (region.box[1] + region.box[3]) / 2] : null;
}

export default function OpportunityMap({
  items,
  now,
  favorites,
  applications,
  playerRegion,
  focus,
  onToggleFavorite,
  onOpen,
}: {
  /** Country chosen in the filters: the map moves to its offers. */
  focus: string;
  items: Opportunity[];
  now: number | null;
  favorites: string[];
  applications: string[];
  playerRegion: string;
  onToggleFavorite: (id: string) => void;
  onOpen: (id: string) => void;
}) {
  const surface = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [view, setView] = useState<View>(home);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const drag = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null);
  const flight = useRef(0);

  useEffect(() => {
    const el = surface.current;
    if (!el) return;
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(flight.current);
    };
  }, []);

  // Offers of the same place share one point.
  const { groups, unplaced } = useMemo(() => {
    const byPlace = new Map<string, { x: number; y: number; items: Opportunity[] }>();
    let unplaced = 0;
    for (const opp of items) {
      const at = placeOf(opp);
      if (!at) {
        unplaced++;
        continue;
      }
      const key = `${Math.round(at[0])}:${Math.round(at[1])}`;
      const group = byPlace.get(key) ?? { x: at[0], y: at[1], items: [] };
      group.items.push(opp);
      byPlace.set(key, group);
    }
    return { groups: [...byPlace.values()], unplaced };
  }, [items]);

  const selected = items.find((o) => o.id === selectedId) ?? groups[0]?.items[0] ?? null;
  const selectedGroup = groups.find((g) => g.items.some((o) => o.id === selected?.id));

  // Map units per pixel: western Europe fits what the panel leaves free at zoom 1.
  const ready = size.w > 0 && size.h > 0;
  const inset = size.w >= WIDE ? PANEL : 0;
  const fit = ready
    ? Math.max((homeEast - homeWest) / (size.w - inset), (homeSouth - homeNorth) / size.h)
    : 1;
  const unit = fit / view.zoom;
  const left = view.cx - ((size.w - inset) * unit) / 2;
  const top = view.cy - (size.h * unit) / 2;
  const toScreen = (x: number, y: number) => [(x - left) / unit, (y - top) / unit];

  const clamp = (v: View): View => ({
    zoom: Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, v.zoom)),
    cx: Math.min(map.frame[2], Math.max(map.frame[0], v.cx)),
    cy: Math.min(map.frame[3], Math.max(map.frame[1], v.cy)),
  });
  /** Glide to a view, or jump when the player asked for less motion. */
  function fly(target: View) {
    cancelAnimationFrame(flight.current);
    const to = clamp(target);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return setView(to);
    const from = view;
    const started = performance.now();
    const step = (time: number) => {
      const t = Math.min(1, (time - started) / 380);
      const e = 1 - (1 - t) ** 3;
      setView({
        cx: from.cx + (to.cx - from.cx) * e,
        cy: from.cy + (to.cy - from.cy) * e,
        zoom: from.zoom * (to.zoom / from.zoom) ** e,
      });
      if (t < 1) flight.current = requestAnimationFrame(step);
    };
    flight.current = requestAnimationFrame(step);
  }
  function locate() {
    const region = regionOf(playerRegion);
    if (!region) return fly(home);
    const [w, n, e, s] = region.box;
    const zoom = Math.min(
      6,
      0.5 / Math.max((e - w) / ((size.w - inset) * fit), (s - n) / (size.h * fit)),
    );
    fly({ cx: (w + e) / 2, cy: (n + s) / 2, zoom });
  }

  // A country picked in the filters brings its offers into view.
  const focused = useRef<string | null>(null);
  useEffect(() => {
    if (!ready || focused.current === focus) return;
    const first = focused.current === null;
    focused.current = focus;
    if (!focus || groups.length === 0) {
      if (!first) fly(home);
      return;
    }
    const xs = groups.map((g) => g.x);
    const ys = groups.map((g) => g.y);
    const w = Math.max(...xs) - Math.min(...xs);
    const h = Math.max(...ys) - Math.min(...ys);
    const zoom = Math.min(
      4,
      0.6 / Math.max(w / ((size.w - inset) * fit), h / (size.h * fit), 0.0001),
    );
    fly({
      cx: (Math.max(...xs) + Math.min(...xs)) / 2,
      cy: (Math.max(...ys) + Math.min(...ys)) / 2,
      zoom,
    });
    // Only a new country or the first measure moves the map.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus, ready]);

  function down(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0 || (event.target as HTMLElement).closest("button"))
      return;
    cancelAnimationFrame(flight.current);
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
  }
  function move(event: PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d || d.id !== event.pointerId) return;
    const dx = event.clientX - d.x;
    const dy = event.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 6) return;
    if (!d.moved) event.currentTarget.setPointerCapture(event.pointerId);
    d.moved = true;
    d.x = event.clientX;
    d.y = event.clientY;
    setView((v) => clamp({ ...v, cx: v.cx - dx * unit, cy: v.cy - dy * unit }));
  }
  const up = () => {
    drag.current = null;
  };

  const playerArea = regionOf(playerRegion);
  const activeArea = selected ? regionOf(selected.region) : undefined;
  const timing = selected && now !== null ? opportunityTiming(selected.closesAt, now) : null;
  const saved = selected ? favorites.includes(selected.id) : false;
  const applied = selected ? applications.includes(selected.id) : false;
  const placed = items.length - unplaced;
  const abroad = items.some((o) => o.country && o.country !== "France");
  const position = selectedGroup ? selectedGroup.items.findIndex((o) => o.id === selected?.id) : 0;
  const callout = selectedGroup && ready ? toScreen(selectedGroup.x, selectedGroup.y) : null;

  return (
    <section className="opp-map" aria-label="Carte des opportunités">
      <div className="opp-map-stage">
        <div
          ref={surface}
          className={`opp-map-surface${view.zoom > 1.05 ? " is-zoomed" : ""}`}
          data-wide={inset > 0 || undefined}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          onDoubleClick={(event) => {
            if ((event.target as HTMLElement).closest("button")) return;
            const rect = event.currentTarget.getBoundingClientRect();
            fly({
              cx: left + (event.clientX - rect.left) * unit,
              cy: top + (event.clientY - rect.top) * unit,
              zoom: view.zoom * 1.7,
            });
          }}
        >
          {ready && (
            <svg
              viewBox={`${left} ${top} ${size.w * unit} ${size.h * unit}`}
              aria-hidden="true"
              focusable="false"
            >
              <g className="opp-map-halo">
                {map.countries.map((c) => (
                  <path key={c.id} d={c.d} />
                ))}
                {regions.map((r) => (
                  <path key={r.name} d={r.d} />
                ))}
              </g>
              <g className="opp-map-countries">
                {map.countries.map((c) => (
                  <path key={c.id} d={c.d} />
                ))}
              </g>
              <g className="opp-map-regions">
                {regions.map((r) => (
                  <path
                    key={r.name}
                    d={r.d}
                    className={
                      r === activeArea ? "is-active" : r === playerArea ? "is-home" : undefined
                    }
                  />
                ))}
              </g>
              <g className="opp-map-labels" fontSize={Math.min(15, 11 + view.zoom * 3) * unit}>
                {neighbours.map(([name, lon, lat]) => {
                  const [x, y] = project(lon, lat);
                  return (
                    <text key={name} x={x} y={y} textAnchor="middle">
                      {name}
                    </text>
                  );
                })}
              </g>
            </svg>
          )}
          {ready && (
            <ul className="opp-map-points">
              {groups.map((group) => {
                const [x, y] = toScreen(group.x, group.y);
                const first = group.items[0];
                const active = group === selectedGroup;
                return (
                  <li key={`${group.x}:${group.y}`} style={{ left: x, top: y }}>
                    <button
                      className={`opp-point${active ? " is-active" : ""}`}
                      aria-pressed={active}
                      aria-label={
                        group.items.length > 1
                          ? `${group.items.length} opportunités à ${first.city}`
                          : `${first.club}, ${first.title}, ${first.city}`
                      }
                      onClick={() => setSelectedId(first.id)}
                    >
                      <i aria-hidden="true" />
                      {group.items.length > 1 && <b aria-hidden="true">{group.items.length}</b>}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {selected && callout && (
            <div
              className={`opp-callout${callout[1] < 130 ? " is-below" : ""}`}
              style={{
                left: Math.min(
                  Math.max(callout[0], callout[1] < 300 ? 226 : 150),
                  Math.max(226, size.w - inset - 150),
                ),
                top: callout[1],
              }}
            >
              <img src={selected.image} width={1100} height={733} alt="" />
              <div>
                <span className="opp-callout-type">
                  <i aria-hidden="true" />
                  {selected.type}
                </span>
                <strong>{selected.club}</strong>
                <small>
                  {selected.city} · {selected.level}
                </small>
              </div>
              <button aria-label={`Ouvrir l’offre de ${selected.club}`} onClick={() => onOpen(selected.id)}>
                <ArrowRight size={18} aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
        <div className="opp-map-tools" role="group" aria-label="Déplacer la carte">
          <button
            aria-label="Zoomer"
            disabled={view.zoom >= MAX_ZOOM - 0.01}
            onClick={() => fly({ ...view, zoom: view.zoom * 1.6 })}
          >
            <Plus size={19} aria-hidden="true" />
          </button>
          <button
            aria-label="Dézoomer"
            disabled={view.zoom <= MIN_ZOOM + 0.01}
            onClick={() => fly({ ...view, zoom: view.zoom / 1.6 })}
          >
            <Minus size={19} aria-hidden="true" />
          </button>
          <button
            aria-label={playerArea ? `Centrer sur ma région, ${playerArea.name}` : "Recentrer sur la France"}
            onClick={locate}
          >
            <LocateFixed size={19} aria-hidden="true" />
          </button>
        </div>
        <p className="opp-map-count">
          <img src="/images/football-dusk.webp" width={1100} height={733} alt="" />
          <ChartNoAxesColumn size={22} aria-hidden="true" />
          <span>
            <strong>{placed}</strong> opportunité{placed > 1 ? "s" : ""} active{placed > 1 ? "s" : ""}
            <small>
              {abroad ? "en Europe" : "en France"}
              {unplaced > 0 && ` · ${unplaced} sans lieu précis`}
            </small>
          </span>
          <ArrowUpRight size={18} aria-hidden="true" />
        </p>
      </div>

      {selected && (
        <article className="opp-panel" aria-label={`${selected.club} : ${selected.title}`}>
          <div className="opp-panel-art">
            <img src={selected.image} width={1100} height={733} alt="" />
            <span className="opp-panel-type">
              <i aria-hidden="true" />
              {selected.type}
            </span>
            <span className="opp-panel-cost">
              <strong>{selected.cost}</strong> Move{selected.cost > 1 ? "s" : ""}
            </span>
            <span className="opportunity-image-note">Visuel d’illustration</span>
          </div>
          <div className="opp-panel-body" tabIndex={0}>
            <header>
              <span className="opp-panel-crest" aria-hidden="true">
                {selected.initials}
              </span>
              <div>
                <h2>{selected.club}</h2>
                <p>{selected.title}</p>
              </div>
            </header>
            {selectedGroup && selectedGroup.items.length > 1 && (
              <div className="opp-panel-stepper">
                <button
                  aria-label="Opportunité précédente au même endroit"
                  disabled={position === 0}
                  onClick={() => setSelectedId(selectedGroup.items[position - 1].id)}
                >
                  <ChevronLeft size={18} aria-hidden="true" />
                </button>
                <span>
                  {position + 1} sur {selectedGroup.items.length} à {selected.city}
                </span>
                <button
                  aria-label="Opportunité suivante au même endroit"
                  disabled={position === selectedGroup.items.length - 1}
                  onClick={() => setSelectedId(selectedGroup.items[position + 1].id)}
                >
                  <ChevronRight size={18} aria-hidden="true" />
                </button>
              </div>
            )}
            <dl className="opp-panel-facts">
              <div>
                <MapPin size={17} aria-hidden="true" />
                <dt>Lieu</dt>
                <dd>
                  {selected.city}
                  {selected.country && selected.country !== "France" && ` (${selected.country})`}
                </dd>
              </div>
              <div>
                <Trophy size={17} aria-hidden="true" />
                <dt>Niveau</dt>
                <dd>{selected.level}</dd>
              </div>
              <div>
                <CalendarClock size={17} aria-hidden="true" />
                <dt>Date limite</dt>
                <dd>{formatClosing(selected.closesAt).split(" à ")[0].split(",")[0]}</dd>
              </div>
            </dl>
            {timing && (
              <p className={`opp-panel-timing${timing.urgent ? " is-urgent" : ""}`}>{timing.label}</p>
            )}
            <h3>Description</h3>
            <p className="opp-panel-text">{selected.description}</p>
            <h3>Profil recherché</h3>
            <ul className="opp-panel-criteria">
              {selected.criteria.map((c) => (
                <li key={c}>
                  <Check size={15} aria-hidden="true" />
                  {c}
                </li>
              ))}
            </ul>
          </div>
          <footer className="opp-panel-foot">
            <button className="button primary" onClick={() => onOpen(selected.id)}>
              {applied ? "Voir ma candidature" : "Voir l’offre complète"}
              <ArrowRight size={17} aria-hidden="true" />
            </button>
            <button
              className={`opp-panel-save${saved ? " saved" : ""}`}
              aria-label={`${saved ? "Retirer" : "Ajouter"} ${selected.club} ${saved ? "des" : "aux"} favoris`}
              aria-pressed={saved}
              onClick={() => onToggleFavorite(selected.id)}
            >
              <Bookmark size={20} fill={saved ? "currentColor" : "none"} aria-hidden="true" />
            </button>
          </footer>
        </article>
      )}
    </section>
  );
}
