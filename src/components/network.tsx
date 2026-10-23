"use client";
import { useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  Mail,
  MapPin,
  Phone,
  Search,
  SlidersHorizontal,
  Star,
  UsersRound,
  X,
} from "lucide-react";
import { contacts } from "@/lib/catalogue";
import { regions } from "@/lib/demo";
import {
  availableContacts,
  contactChannel,
  contactTier,
  contactTiers,
  initialNetworkFilters,
  type NetworkFilters,
} from "@/lib/network";
import { Credit } from "./ui";
import { NextMoveMascot } from "./next-move-mascot";
import { NetworkScene, networkRoleTitle } from "./network-scene";

const advancedKeys = ["category", "level", "channel", "tier"] as const;
export function Network({
  acquired,
  onContact,
  onJourney,
  onOpportunities,
}: {
  acquired: string[];
  onContact: (id: string) => void;
  onJourney: () => void;
  onOpportunities: () => void;
}) {
  const [filters, setFilters] = useState<NetworkFilters>(initialNetworkFilters);
  const [expanded, setExpanded] = useState(false);
  const visible = availableContacts(filters, acquired);
  const active = advancedKeys.filter(
    (key) => filters[key] !== initialNetworkFilters[key],
  );
  const change = (key: keyof NetworkFilters, value: string) =>
    setFilters((f) => ({ ...f, [key]: value }));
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
  return (
    <div className="network-page">
      <header className="network-header">
        <div className="network-header-copy">
          <span className="network-eyebrow">
            <i /> LE RÉSEAU / NEXT MOVE
          </span>
          <h1>
            Le bon contact.
            <br />
            <span>Le prochain move.</span>
          </h1>
          <p>Coachs, recruteurs, clubs. À toi de créer la rencontre.</p>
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
      <section className="network-search" aria-label="Rechercher un contact">
        <div className="network-toolbar">
          <label className="network-field network-query">
            <span>Qui cherches-tu ?</span>
            <span className="network-search-input">
              <Search size={18} aria-hidden="true" />
              <input
                type="search"
                value={filters.query}
                onChange={(e) => change("query", e.target.value)}
                placeholder="Coach, recruteur, secrétariat…"
              />
            </span>
          </label>
          {select("region", "Région des contacts", [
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
            ...new Set(
              contacts
                .map((c) => c.category)
                .filter((c) => c !== "Toutes catégories"),
            ),
          ])}
          {select("level", "Niveau visé", [
            "Tous les niveaux",
            ...new Set(contacts.map((c) => c.level)),
          ])}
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
            {visible.length} contact{visible.length !== 1 ? "s" : ""} disponible
            {visible.length !== 1 ? "s" : ""}
          </h2>
          <span>Catalogue de démonstration</span>
        </div>
        {visible.length > 0 ? (
          <div className="network-contact-grid">
            {visible.map((c) => (
              <article
                className={`connection-card tier-${c.tier} role-${c.character}`}
                key={c.id}
              >
                <div className="connection-art">
                  <div className="connection-art-labels">
                    <span className="connection-access">
                      <span className="connection-stars" aria-hidden="true">
                        {Array.from(
                          { length: contactTier(c.tier).stars },
                          (_, i) => (
                            <Star key={i} size={9} fill="currentColor" />
                          ),
                        )}
                      </span>
                      {contactTier(c.tier).label}
                    </span>
                    <span className="connection-channel">
                      {c.channel === "phone" ? (
                        <Phone size={12} aria-hidden="true" />
                      ) : (
                        <Mail size={12} aria-hidden="true" />
                      )}
                      {contactChannel(c)}
                    </span>
                  </div>
                  <span className="connection-role-word" aria-hidden="true">
                    {networkRoleTitle(c.character)}
                  </span>
                  <NetworkScene role={c.character} />
                  <div className="connection-character">
                    <NextMoveMascot role={c.character} />
                  </div>
                  <span className="connection-edition" aria-hidden="true">
                    NEXT MOVE <ArrowUpRight size={11} />
                  </span>
                </div>
                <div className="connection-info">
                  <h3>{c.role}</h3>
                  <p className="connection-region">
                    <MapPin size={13} aria-hidden="true" />
                    {c.region}
                  </p>
                  <p className="connection-level">
                    {c.category}
                    <span aria-hidden="true"> · </span>
                    {c.level}
                  </p>
                  <footer>
                    {c.cost === 0 ? (
                      <strong className="connection-free">Gratuit</strong>
                    ) : (
                      <Credit amount={c.cost} />
                    )}
                    <button
                      className="connection-open"
                      onClick={() => onContact(c.id)}
                    >
                      Débloquer{" "}
                      <span>
                        <ArrowUpRight size={17} aria-hidden="true" />
                      </span>
                    </button>
                  </footer>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="network-empty">
            <Search size={24} aria-hidden="true" />
            <h3>Aucun contact pour cette recherche.</h3>
            <p>Essaie une autre fonction ou élargis tes critères.</p>
            <button className="button secondary" onClick={reset}>
              Réinitialiser les filtres
            </button>
          </div>
        )}
      </section>
      <p className="network-note">
        Un contact n’est pas forcément en recrutement. Pour une recherche de
        joueur en cours,{" "}
        <button onClick={onOpportunities}>
          voir les opportunités <ArrowRight size={13} aria-hidden="true" />
        </button>
      </p>
    </div>
  );
}
