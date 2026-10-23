"use client";
import { useState } from "react";
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  CircleHelp,
  LockKeyhole,
  Mail,
  MapPin,
  Phone,
  RotateCcw,
  Star,
  UsersRound,
} from "lucide-react";
import { contacts, type ContactTier } from "@/lib/catalogue";
import { regions } from "@/lib/demo";
import {
  availableContacts,
  characterImage,
  contactChannel,
  contactTier,
  contactTiers,
  initialNetworkFilters,
  networkCharacters,
  type NetworkFilters,
} from "@/lib/network";
import { Credit } from "./ui";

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
  const [tier, setTier] = useState<ContactTier>("premium");
  const visible = availableContacts(filters, tier, acquired);
  const change = (key: keyof NetworkFilters, value: string) =>
    setFilters((f) => ({ ...f, [key]: value }));
  const reset = () => {
    setFilters(initialNetworkFilters);
    setTier("premium");
  };
  const select = (
    key: "region" | "category" | "level",
    label: string,
    options: string[],
  ) => (
    <label className="network-field">
      <span>{label}</span>
      <span className="network-select">
        {key === "region" && <MapPin size={16} aria-hidden="true" />}
        <select
          aria-label={label}
          value={filters[key]}
          onChange={(e) => change(key, e.target.value)}
        >
          {options.map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
        <ChevronDown size={15} aria-hidden="true" />
      </span>
    </label>
  );
  return (
    <div className="network-page">
      <section className="network-intro">
        <div className="network-intro-copy">
          <span className="eyebrow">
            NEXT MOVE / LES CONNEXIONS QUI COMPTENT
          </span>
          <h1>
            Le réseau<span>.</span>
          </h1>
          <h2>
            Les bonnes personnes.
            <br />
            Ton prochain move.
          </h2>
          <p>
            Un coach, un recruteur, un club. Choisis l’interlocuteur qui
            correspond à ton projet et ouvre la discussion.
          </p>
          <div className="network-intro-actions">
            <button
              className="button primary"
              onClick={() => {
                const select = document.querySelector<HTMLSelectElement>(
                  '[aria-label="Région des contacts"]',
                );
                select?.focus({ preventScroll: true });
                document.getElementById("network-selection")?.scrollIntoView({
                  behavior: matchMedia("(prefers-reduced-motion: reduce)")
                    .matches
                    ? "instant"
                    : "smooth",
                  block: "start",
                });
              }}
            >
              Composer mon réseau <ArrowDown size={16} />
            </button>
            <button className="network-owned" onClick={onJourney}>
              <UsersRound size={16} />
              Mes contacts <span>{acquired.length}</span>
            </button>
          </div>
        </div>
        <div className="network-cast" aria-hidden="true">
          <div className="cast-orbit" />
          {[
            ["director", "DIRECTION"],
            ["coach", "COACHING"],
            ["scout", "RECRUTEMENT"],
          ].map(([id, label], i) => (
            <div className={`cast-card cast-${i}`} key={id}>
              <img
                src={`/images/network/${id}.webp`}
                alt=""
                fetchPriority={i === 1 ? "high" : "auto"}
              />
              <span className="cast-nm">
                NM<span>CONNECTIONS</span>
              </span>
              <span className="cast-label">
                {label}
                <ArrowUpRight size={14} />
              </span>
            </div>
          ))}
          <span className="cast-caption">
            CHAQUE CONNEXION OUVRE UNE CONVERSATION.
          </span>
        </div>
      </section>

      <div className="network-route" aria-label="Les étapes du réseau">
        <span>
          <b>01</b>Définis ta recherche
        </span>
        <i />
        <span>
          <b>02</b>Choisis ton accès
        </span>
        <i />
        <span>
          <b>03</b>Révèle ton contact
        </span>
      </div>

      <section
        className="network-search"
        id="network-selection"
        aria-labelledby="network-search-title"
      >
        <div className="network-section-label">
          <span>01 / TON TERRAIN DE JEU</span>
          <h2 id="network-search-title">
            Où veux-tu faire ton prochain move ?
          </h2>
        </div>
        <div className="network-filters">
          {select("region", "Région des contacts", [
            "Toutes les régions",
            ...regions,
          ])}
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
        </div>
      </section>

      <section
        className="network-access"
        aria-labelledby="network-access-title"
      >
        <div className="network-section-label">
          <span>02 / TON TYPE D’ACCÈS</span>
          <h2 id="network-access-title">La bonne porte d’entrée.</h2>
        </div>
        <div
          className="network-tier-grid"
          role="group"
          aria-label="Type d’accès"
        >
          {contactTiers.map((t) => {
            const count = availableContacts(filters, t.id, acquired).length;
            return (
              <button
                key={t.id}
                className={`network-tier tier-${t.id}`}
                aria-label={`Accès ${t.label}`}
                aria-pressed={tier === t.id}
                onClick={() => setTier(t.id)}
              >
                <span className="tier-top">
                  <span className="tier-stars" aria-hidden="true">
                    {Array.from({ length: t.stars }, (_, i) => (
                      <Star key={i} size={13} fill="currentColor" />
                    ))}
                  </span>
                  <span className="tier-radio">
                    {tier === t.id && <Check size={12} />}
                  </span>
                </span>
                <strong>{t.label}</strong>
                <span className="tier-subtitle">{t.subtitle}</span>
                <p>{t.description}</p>
                <span className="tier-bottom">
                  <b>{t.price}</b>
                  <small>
                    {count} disponible{count !== 1 ? "s" : ""}
                  </small>
                </span>
              </button>
            );
          })}
        </div>
        <p className="network-selected-description">
          <strong>{contactTier(tier).label}</strong> ·{" "}
          {contactTier(tier).description}
        </p>
        <p className="network-price-note">
          Tarifs de démonstration. Le prix exact est indiqué sur chaque carte.
        </p>
      </section>

      <section
        className="network-results"
        aria-labelledby="network-results-title"
      >
        <div className="network-results-heading">
          <div className="network-section-label">
            <span>03 / TA PROCHAINE CONNEXION</span>
            <h2 id="network-results-title">À toi de choisir.</h2>
          </div>
          <span role="status" aria-live="polite">
            {visible.length} contact{visible.length !== 1 ? "s" : ""} ·{" "}
            {contactTier(tier).label}
          </span>
        </div>
        <div
          className="network-roles"
          role="group"
          aria-label="Fonction du contact"
        >
          <button
            aria-pressed={filters.character === "all"}
            onClick={() => change("character", "all")}
          >
            Tous les rôles
          </button>
          {networkCharacters.map((r) => (
            <button
              key={r.id}
              aria-pressed={filters.character === r.id}
              onClick={() => change("character", r.id)}
            >
              {r.label}
            </button>
          ))}
        </div>
        <p className="network-illustration-note">
          Personnages illustrés NEXT MOVE · ils représentent des métiers, pas
          les personnes contactées.
        </p>
        {visible.length ? (
          <div className="network-contact-grid">
            {visible.map((c) => (
              <article
                className={`contact-card connection-card tier-${c.tier}`}
                key={c.id}
              >
                <div className="connection-art">
                  <img src={characterImage(c)} alt="" loading="lazy" />
                  <div className="connection-art-top">
                    <span className="connection-access">
                      {contactTier(c.tier).label}
                    </span>
                    <span className="connection-brand" aria-hidden="true">
                      NM↗
                    </span>
                  </div>
                  <span className="connection-channel">
                    {c.channel === "phone" ? (
                      <Phone size={13} />
                    ) : (
                      <Mail size={13} />
                    )}
                    {contactChannel(c)}
                  </span>
                  <span className="connection-serial" aria-hidden="true">
                    NM / {c.id.replace("contact-", "").padStart(3, "0")}
                  </span>
                </div>
                <div className="connection-body">
                  <h3>{c.role}</h3>
                  <p>
                    {c.category} <span>·</span> {c.level}
                  </p>
                  <span className="connection-region">
                    <MapPin size={13} />
                    {c.region}
                  </span>
                  <div className="connection-hidden">
                    <LockKeyhole size={12} />
                    <span>Identité et coordonnées à révéler</span>
                  </div>
                  <div className="connection-bottom">
                    {c.cost === 0 ? (
                      <strong className="connection-free">Gratuit</strong>
                    ) : (
                      <Credit amount={c.cost} />
                    )}
                    <button
                      onClick={() => onContact(c.id)}
                      className="connection-open"
                    >
                      Débloquer
                      <ArrowUpRight size={16} />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="network-empty">
            <UsersRound size={28} />
            <h3>Aucun nouveau contact pour cette sélection.</h3>
            <p>
              Essaie un autre accès ou élargis tes critères. Tes contacts
              débloqués sont conservés dans tes démarches.
            </p>
            <button className="button secondary" onClick={reset}>
              <RotateCcw size={15} />
              Réinitialiser les filtres
            </button>
          </div>
        )}
      </section>
      <aside className="network-note">
        <CircleHelp size={20} />
        <div>
          <strong>Un contact, c’est le début de la discussion.</strong>
          <p>
            Les coordonnées peuvent être accessibles à d’autres joueurs. Elles
            ne garantissent ni recrutement en cours, ni réponse. Pour un besoin
            identifié, découvre les{" "}
            <button onClick={onOpportunities}>
              opportunités <ArrowRight size={12} />
            </button>
            .
          </p>
          <small>Contacts fictifs dans cet aperçu. Aucun paiement réel.</small>
        </div>
      </aside>
    </div>
  );
}
