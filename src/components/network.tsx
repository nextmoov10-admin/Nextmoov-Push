"use client";
import { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  Handshake,
  MapPin,
  Search,
  ShieldHalf,
  SlidersHorizontal,
  UsersRound,
  X,
} from "lucide-react";
import { agencies, clubs, contacts, isAgency } from "@/lib/catalogue";
import { championshipsOf } from "@/lib/championships";
import {
  agencyBands,
  clubBands,
  clubCompatibility,
  clubContacts,
  clubCountries,
  clubPlace,
  clubRegions,
  clubRarity,
  lowestClubPrice,
  matchingClubs,
  contactTier,
  contactTiers,
  initialNetworkFilters,
  type NetworkFilters,
} from "@/lib/network";
import { ChampionshipBadges, ClubCard, MatchGauge, RarityStars, type MatchProfile } from "./club-card";
import { TeamBandRow } from "./team-band";
import { ClubCrest } from "./club-crest";

const PAGE = 24;
// Read when the screen opens: the team can add clubs and contacts at any time.
const allCategories = () =>
  [
    ...new Set([
      ...clubs.flatMap((c) => c.categories ?? []),
      ...contacts.map((c) => c.category),
    ]),
  ]
    .filter((c) => c !== "Toutes catégories")
    .sort((a, b) => a.localeCompare(b, "fr", { numeric: true }));
const allLevels = () => [...new Set(contacts.map((c) => c.level).filter(Boolean))];
const advancedKeys = ["category", "level", "channel", "tier"] as const;
export function Network({
  clubId,
  onClub,
  acquired,
  onContact,
  onJourney,
  onOpportunities,
  profile,
  startOnAgents = false,
}: {
  /** Opened from « Contacter un agent »: show the agents first. */
  startOnAgents?: boolean;
  profile?: MatchProfile;
  clubId: string | null;
  onClub: (id: string | null) => void;
  acquired: string[];
  onContact: (id: string) => void;
  onJourney: () => void;
  onOpportunities: () => void;
}) {
  const categories = allCategories();
  const levels = allLevels();
  const [filters, setFilters] = useState<NetworkFilters>(initialNetworkFilters);
  const [expanded, setExpanded] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const [kind, setKind] = useState<"clubs" | "agents">(startOnAgents ? "agents" : "clubs");
  const visible = matchingClubs(filters);
  const openClub = clubs.find((club) => club.id === clubId) ?? agencies.find((a) => a.id === clubId);
  const active = advancedKeys.filter(
    (key) => filters[key] !== initialNetworkFilters[key],
  );
  const change = (key: keyof NetworkFilters, value: string) => {
    setFilters((f) => {
      const next = { ...f, [key]: value };
      // A region from another country would leave an empty list.
      if (
        key === "country" &&
        !clubRegions(value).includes(next.region)
      )
        next.region = initialNetworkFilters.region;
      return next;
    });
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
        {(key === "region" || key === "country") && <MapPin size={16} aria-hidden="true" />}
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
    const agency = isAgency(openClub);
    const bands = agency ? agencyBands(openClub) : clubBands(openClub);
    const badges = championshipsOf(openClub.championships);
    const teams = bands.filter((b) => b.category !== null).length;
    const lowest = lowestClubPrice(openClub.id);
    const rarity = clubRarity(openClub);
    return (
      <div className="network-page">
        <button className="club-back" onClick={() => onClub(null)}>
          <ArrowLeft size={16} aria-hidden="true" />
          {agency ? "Toutes les agences" : "Tous les clubs"}
        </button>
        <header className={`club-header ${agency ? "is-agency" : `rarity-${rarity.tone}`}`}>
          <span aria-hidden="true">
            <ClubCrest club={openClub} />
          </span>
          <div>
            <h1>{openClub.name}</h1>
            <p>{clubPlace(openClub)}</p>
            {agency ? <span className="agency-tag">Agence</span> : <RarityStars rarity={rarity} />}
          </div>
          <dl className="club-facts">
            <div>
              <dd>{staff.length}</dd>
              <dt>
                {agency ? "agent" : "contact"}
                {staff.length > 1 ? "s" : ""}
              </dt>
            </div>
            {agency ? (
              <div>
                <dd>{openClub.players ?? "—"}</dd>
                <dt>joueur{(openClub.players ?? 0) > 1 ? "s" : ""}</dt>
              </div>
            ) : (
              <div>
                <dd>{teams || "—"}</dd>
                <dt>équipe{teams > 1 ? "s" : ""}</dt>
              </div>
            )}
            <div>
              <dd>{lowest ?? "0"}</dd>
              <dt>{lowest === null ? "Move" : "Moves minimum"}</dt>
            </div>
          </dl>
          {agency
            ? badges.length > 0 && (
                <div className="club-match agency-championships">
                  <ChampionshipBadges items={badges} />
                  <small>Championnats des joueurs représentés</small>
                </div>
              )
            : profile && (
                <div className="club-match">
                  <MatchGauge value={clubCompatibility(openClub, profile)} size="lg" />
                </div>
              )}
        </header>
        {profile && !agency && (
          <p className="club-match-note">
            Compatibilité calculée sur ta catégorie d’âge et ta région.
          </p>
        )}
        <section className="club-bands" aria-labelledby="club-staff-title">
          <h2 id="club-staff-title" className="visually-hidden">
            {staff.length} {agency ? "agent" : "contact"}
            {staff.length > 1 ? "s" : ""} {agency ? "à l’agence" : "au club"}
          </h2>
          {bands.map((band) => (
            <TeamBandRow
              key={band.id}
              band={band}
              acquired={acquired}
              // How well a player fits is about a club's team, not an agent.
              profile={agency ? undefined : profile}
              noun={agency ? "agent" : "contact"}
              onContact={onContact}
            />
          ))}
        </section>
      </div>
    );
  }
  return (
    <div className="network-page">
      <header className="network-header">
        <div className="network-header-copy">
          <h1>Le Réseau</h1>
          <p>Trouve ton club, puis la personne à appeler.</p>
        </div>
        <div className="network-switch" role="group" aria-label="Type de contacts">
          <button aria-pressed={kind === "clubs"} onClick={() => setKind("clubs")}>
            <ShieldHalf size={18} aria-hidden="true" />
            Clubs
          </button>
          <button aria-pressed={kind === "agents"} onClick={() => setKind("agents")}>
            <Handshake size={18} aria-hidden="true" />
            Agents
          </button>
        </div>
        <button className="network-owned" onClick={onJourney}>
          <UsersRound size={15} aria-hidden="true" />
          Mes contacts <span>{acquired.length}</span>
          <ArrowUpRight size={14} aria-hidden="true" />
        </button>
      </header>
      {kind === "agents" ? (
        <section className="network-results" aria-labelledby="network-agents-title">
          <div className="network-results-heading">
            <h2 id="network-agents-title" className={agencies.length ? undefined : "visually-hidden"}>
              {agencies.length
                ? `${agencies.length} agence${agencies.length > 1 ? "s" : ""} disponible${agencies.length > 1 ? "s" : ""}`
                : "Agents"}
            </h2>
          </div>
          {agencies.length > 0 ? (
            <div className="network-contact-grid club-grid">
              {agencies.map((agency) => (
                <ClubCard
                  key={agency.id}
                  club={agency}
                  owned={clubContacts(agency.id).filter((c) => acquired.includes(c.id)).length}
                  onOpen={onClub}
                />
              ))}
            </div>
          ) : (
            <div className="network-empty network-agents-soon">
              <Handshake size={26} aria-hidden="true" />
              <h3>Les agents arrivent bientôt.</h3>
              <p>
                On ajoute des agents sportifs au Réseau. Tu pourras les débloquer
                ici, comme les contacts des clubs.
              </p>
              <button className="button secondary" onClick={() => setKind("clubs")}>
                Voir les clubs
              </button>
            </div>
          )}
        </section>
      ) : (
      <>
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
          {select("country", "Pays", ["Tous les pays", ...clubCountries()])}
          {select("region", "Région du club", [
            "Toutes les régions",
            ...clubRegions(filters.country),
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
          <h2 id="network-results-title">
            <span role="status">
              {visible.length} club{visible.length !== 1 ? "s" : ""} disponible
              {visible.length !== 1 ? "s" : ""}
            </span>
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
                profile={profile}
                onOpen={onClub}
              />
            ))}
          </div>
        ) : (
          <div className="network-empty">
            <Search size={24} aria-hidden="true" />
            <h3>Aucun club pour cette recherche.</h3>
            <p>Essaie un autre nom ou élargis tes critères.</p>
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
      </>
      )}
      <p className="network-note">
        <button onClick={onOpportunities}>
          Explorer les opportunités <ArrowRight size={13} aria-hidden="true" />
        </button>
      </p>
    </div>
  );
}
