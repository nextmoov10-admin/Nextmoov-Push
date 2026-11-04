"use client";
import { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  MapPin,
  Search,
  SlidersHorizontal,
  UsersRound,
  X,
} from "lucide-react";
import { clubs, contacts } from "@/lib/catalogue";
import {
  clubContacts,
  clubPlace,
  matchingClubs,
  contactTier,
  contactTiers,
  initialNetworkFilters,
  type NetworkFilters,
} from "@/lib/network";
import { NextMoveMascot } from "./next-move-mascot";
import { ClubCard } from "./club-card";
import { ClubCrest } from "./club-crest";
import { ContactCard } from "./contact-card";

const PAGE = 24;
const regions = [...new Set(clubs.map((c) => c.region))].sort((a, b) =>
  a.localeCompare(b, "fr"),
);
const categories = [
  ...new Set([
    ...clubs.flatMap((c) => c.categories ?? []),
    ...contacts.map((c) => c.category),
  ]),
]
  .filter((c) => c !== "Toutes catégories")
  .sort((a, b) => a.localeCompare(b, "fr", { numeric: true }));
const levels = [...new Set(contacts.map((c) => c.level).filter(Boolean))];
const advancedKeys = ["category", "level", "channel", "tier"] as const;
export function Network({
  clubId,
  onClub,
  acquired,
  onContact,
  onJourney,
  onOpportunities,
}: {
  clubId: string | null;
  onClub: (id: string | null) => void;
  acquired: string[];
  onContact: (id: string) => void;
  onJourney: () => void;
  onOpportunities: () => void;
}) {
  const [filters, setFilters] = useState<NetworkFilters>(initialNetworkFilters);
  const [expanded, setExpanded] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const visible = matchingClubs(filters);
  const openClub = clubs.find((club) => club.id === clubId);
  const active = advancedKeys.filter(
    (key) => filters[key] !== initialNetworkFilters[key],
  );
  const change = (key: keyof NetworkFilters, value: string) => {
    setFilters((f) => ({ ...f, [key]: value }));
    setShown(PAGE);
  };
  const reset = () => setFilters(initialNetworkFilters);
  const filterLabel = (key: (typeof advancedKeys)[number]) =>
    key === "tier"
      ? contactTiers.find((t) => t.id === filters.tier)?.label
      : key === "channel"
        ? filters.channel === "phone"
          ? "Téléphone"
          : "E-mail"
        : filters[key];
  const select = (
    key: keyof NetworkFilters,
    label: string,
    options: (string | { value: string; label: string })[],
  ) => (
    <label className="network-field">
      <span>{label}</span>
      <span className="network-select">
        {key === "region" && <MapPin size={16} aria-hidden="true" />}
        <select
          value={filters[key]}
          onChange={(e) => change(key, e.target.value)}
        >
          {options.map((o) => (
            <option
              key={typeof o === "string" ? o : o.value}
              value={typeof o === "string" ? o : o.value}
            >
              {typeof o === "string" ? o : o.label}
            </option>
          ))}
        </select>
        <ChevronDown size={14} aria-hidden="true" />
      </span>
    </label>
  );
  if (openClub) {
    const staff = clubContacts(openClub.id);
    return (
      <div className="network-page">
        <button className="club-back" onClick={() => onClub(null)}>
          <ArrowLeft size={16} aria-hidden="true" />
          Tous les clubs
        </button>
        <header className="club-header">
          <span aria-hidden="true">
            <ClubCrest club={openClub} />
          </span>
          <div>
            <span className="network-eyebrow">
              <i /> LE RÉSEAU / CLUB
            </span>
            <h1>{openClub.name}</h1>
            <p>
              {clubPlace(openClub)}
            </p>
          </div>
        </header>
        <section className="network-results" aria-labelledby="club-staff-title">
          <div className="network-results-heading">
            <h2 id="club-staff-title">
              {staff.length} contact{staff.length > 1 ? "s" : ""} au club
            </h2>
          </div>
          <div className="network-contact-grid">
            {staff.map((c) => (
              <ContactCard
                key={c.id}
                contact={c}
                owned={acquired.includes(c.id)}
                onOpen={onContact}
              />
            ))}
          </div>
        </section>
      </div>
    );
  }
  return (
    <div className="network-page">
      <header className="network-header">
        <div className="network-header-copy">
          <span className="network-eyebrow">
            <i /> LE RÉSEAU / NEXT MOVE
          </span>
          <h1>
            Le bon club.
            <br />
            <span>Le bon contact.</span>
          </h1>
          <p>Trouve ton club, puis la personne à appeler.</p>
          <button className="network-owned" onClick={onJourney}>
            <UsersRound size={15} aria-hidden="true" />
            Mes contacts <span>{acquired.length}</span>
            <ArrowUpRight size={14} aria-hidden="true" />
          </button>
        </div>
        <div className="network-header-art" aria-hidden="true">
          <svg className="network-trajectory" viewBox="0 0 600 280" fill="none">
            <path
              d="M-30 230h160q30 0 48-30L283 42q18-30 46-30h300"
              stroke="currentColor"
              strokeWidth="5"
              strokeLinecap="round"
            />
            <circle cx="130" cy="230" r="11" fill="currentColor" />
            <circle cx="329" cy="12" r="11" fill="currentColor" />
          </svg>
          <span className="network-header-word">MOVE.</span>
          <div className="network-hero-scout">
            <NextMoveMascot role="scout" />
          </div>
          <div className="network-hero-coach">
            <NextMoveMascot role="coach" />
          </div>
          <span className="network-art-signature">
            UNE CONNEXION PEUT TOUT CHANGER. <ArrowUpRight size={13} />
          </span>
        </div>
      </header>
      <section className="network-search" aria-label="Rechercher un club">
        <div className="network-toolbar">
          <label className="network-field network-query">
            <span>Quel club cherches-tu ?</span>
            <span className="network-search-input">
              <Search size={18} aria-hidden="true" />
              <input
                type="search"
                value={filters.query}
                onChange={(e) => change("query", e.target.value)}
                placeholder="Club, ville, coach, recruteur…"
              />
            </span>
          </label>
          {select("region", "Région du club", [
            "Toutes les régions",
            ...regions,
          ])}
          <button
            className="network-filter-toggle"
            aria-expanded={expanded}
            aria-controls="network-more-filters"
            onClick={() => setExpanded(!expanded)}
          >
            <SlidersHorizontal size={16} aria-hidden="true" />
            Filtres{active.length > 0 && <span>{active.length}</span>}
          </button>
        </div>
        <div
          id="network-more-filters"
          className="network-more-filters"
          hidden={!expanded}
        >
          {select("category", "Catégorie", [
            "Toutes les catégories",
            ...categories,
          ])}
          {levels.length > 0 &&
            select("level", "Niveau visé", ["Tous les niveaux", ...levels])}
          {select("channel", "Coordonnées", [
            { value: "all", label: "Téléphone et e-mail" },
            { value: "phone", label: "Téléphone" },
            { value: "email", label: "E-mail" },
          ])}
          {select("tier", "Gamme", [
            { value: "all", label: "Toutes les gammes" },
            ...contactTiers.map((t) => ({ value: t.id, label: t.label })),
          ])}
        </div>
        {active.length > 0 && (
          <div className="network-active-filters" aria-label="Filtres actifs">
            {active.map((key) => (
              <button
                key={key}
                onClick={() => change(key, initialNetworkFilters[key])}
                aria-label={`Retirer le filtre ${filterLabel(key)}`}
              >
                {filterLabel(key)}
                <X size={12} aria-hidden="true" />
              </button>
            ))}
          </div>
        )}
      </section>
      <section
        className="network-results"
        aria-labelledby="network-results-title"
      >
        <div className="network-results-heading">
          <h2 id="network-results-title" role="status" aria-live="polite">
            {visible.length} club{visible.length !== 1 ? "s" : ""} disponible
            {visible.length !== 1 ? "s" : ""}
          </h2>
        </div>
        {visible.length > 0 ? (
          <div className="network-contact-grid club-grid">
            {visible.slice(0, shown).map((club) => (
              <ClubCard
                key={club.id}
                club={club}
                owned={
                  clubContacts(club.id).filter((c) => acquired.includes(c.id))
                    .length
                }
                onOpen={onClub}
              />
            ))}
          </div>
        ) : (
          <div className="network-empty">
            <Search size={24} aria-hidden="true" />
            <h3>Aucun club pour cette recherche.</h3>
            <p>Essaie une autre fonction ou élargis tes critères.</p>
            <button className="button secondary" onClick={reset}>
              Réinitialiser les filtres
            </button>
          </div>
        )}
        {visible.length > shown && (
          <button
            className="button secondary club-more"
            onClick={() => setShown((n) => n + PAGE)}
          >
            Voir plus de clubs
          </button>
        )}
      </section>
      <p className="network-note">
        <button onClick={onOpportunities}>
          Explorer les opportunités <ArrowRight size={13} aria-hidden="true" />
        </button>
      </p>
    </div>
  );
}
