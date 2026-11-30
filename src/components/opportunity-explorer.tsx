"use client";
import { useState } from "react";
import dynamic from "next/dynamic";
import { ChevronDown, SearchX } from "lucide-react";
import type { Opportunity } from "@/lib/demo";
import { OpportunitySwipe } from "./opportunity-swipe";

// The map and its geometry only load when the player opens that view.
const OpportunityMap = dynamic(() => import("./opportunity-map"), {
  ssr: false,
  loading: () => (
    <p className="opp-map-loading" role="status">
      Chargement de la carte…
    </p>
  ),
});

export type OpportunityMode = "list" | "map";
const filters = [
  { key: "level", all: "Tous les niveaux", label: "Niveau" },
  { key: "position", all: "Tous les postes", label: "Poste" },
  { key: "country", all: "Tous les pays", label: "Pays" },
] as const;
type FilterKey = (typeof filters)[number]["key"];
const none = { level: "", position: "", country: "", within: "" };
/** Three levels a player understands at once; the country filter does the rest. */
const levelNames = ["Régional", "National", "Étranger"];
export const levelGroup = (o: Opportunity) =>
  (o.country ?? "France") !== "France" ? "Étranger" : /national|ligue [123]|\b[nl][123]\b/i.test(o.level) ? "National" : "Régional";
const valueOf = (o: Opportunity, key: FilterKey) =>
  key === "country" ? (o.country ?? "France") : key === "level" ? levelGroup(o) : o[key];
const DAY = 24 * 60 * 60 * 1000;

/** The open opportunities, as a deck of cards or on the map, behind the same filters. */
export function OpportunityExplorer({
  mode,
  items,
  now,
  favorites,
  applications,
  playerRegion,
  onToggleFavorite,
  onOpen,
  onBuy,
  onFavorites,
}: {
  mode: OpportunityMode;
  items: Opportunity[];
  now: number | null;
  favorites: string[];
  applications: string[];
  playerRegion: string;
  onToggleFavorite: (id: string) => void;
  onOpen: (id: string) => void;
  onBuy: (id: string) => void;
  onFavorites: () => void;
}) {
  const [chosen, setChosen] = useState(none);
  const active = Object.values(chosen).some(Boolean);
  const shown = items.filter(
    (o) =>
      filters.every((f) => !chosen[f.key] || valueOf(o, f.key) === chosen[f.key]) &&
      (!chosen.within ||
        now === null ||
        Date.parse(o.closesAt) - now <= Number(chosen.within) * DAY),
  );
  return (
    <>
      <div className="opp-filters" role="group" aria-label="Filtrer les opportunités">
        {filters.map((f) => (
          <label key={f.key} className={`opp-filter${chosen[f.key] ? " is-set" : ""}`}>
            <select
              aria-label={f.label}
              value={chosen[f.key]}
              onChange={(e) => setChosen((c) => ({ ...c, [f.key]: e.target.value }))}
            >
              <option value="">{f.all}</option>
              {(f.key === "level"
                ? levelNames
                : [...new Set(items.map((o) => valueOf(o, f.key)))].sort((a, b) => a.localeCompare(b, "fr"))
              ).map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
            <ChevronDown size={15} aria-hidden="true" />
          </label>
        ))}
        <label className={`opp-filter${chosen.within ? " is-set" : ""}`}>
          <select
            aria-label="Date limite"
            value={chosen.within}
            onChange={(e) => setChosen((c) => ({ ...c, within: e.target.value }))}
          >
            <option value="">Toutes les dates</option>
            <option value="30">Clôture sous 30 jours</option>
            <option value="90">Clôture sous 3 mois</option>
            <option value="180">Clôture sous 6 mois</option>
          </select>
          <ChevronDown size={15} aria-hidden="true" />
        </label>
        {active && (
          <button className="opp-filters-reset" onClick={() => setChosen(none)}>
            Effacer
          </button>
        )}
        <span className="opp-filters-count" role="status">
          {shown.length} opportunité{shown.length > 1 ? "s" : ""}
        </span>
      </div>
      {shown.length === 0 ? (
        <div className="network-empty">
          <SearchX size={24} aria-hidden="true" />
          <h3>Aucune opportunité pour ces critères.</h3>
          <p>Élargis ta recherche pour en voir davantage.</p>
          <button className="button secondary" onClick={() => setChosen(none)}>
            Effacer les filtres
          </button>
        </div>
      ) : mode === "map" ? (
        <OpportunityMap
          items={shown}
          now={now}
          favorites={favorites}
          applications={applications}
          playerRegion={playerRegion}
          focus={chosen.country}
          onToggleFavorite={onToggleFavorite}
          onOpen={onOpen}
        />
      ) : (
        <OpportunitySwipe
          items={shown}
          now={now}
          favorites={favorites}
          applications={applications}
          onToggleFavorite={onToggleFavorite}
          onOpen={onOpen}
          onBuy={onBuy}
          onFavorites={onFavorites}
        />
      )}
    </>
  );
}
