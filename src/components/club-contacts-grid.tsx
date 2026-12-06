"use client";
import { useState } from "react";
import { Mail, Phone, User, Search } from "lucide-react";
import type { Contact } from "@/lib/catalogue";
import type { MatchProfile, TeamBand } from "@/lib/network";

export function ClubContactsGrid({
  bands,
  acquired,
  profile,
  onContact,
}: {
  bands: TeamBand[];
  acquired: string[];
  profile?: MatchProfile;
  onContact: (id: string) => void;
}) {
  const allContacts = bands.flatMap((b) => b.contacts);
  const allMissing = bands.flatMap((b) =>
    b.missing.map((role) => ({ role, category: b.category, team: b.label }))
  );

  const [filterTeam, setFilterTeam] = useState<string | null>(null);

  const visibleContacts = filterTeam
    ? allContacts.filter((c) => {
        const band = bands.find((b) => b.id === filterTeam);
        if (!band) return false;
        if (band.category === null) return !c.category || c.category === "Toutes catégories";
        return c.category === band.category;
      })
    : allContacts;

  const visibleMissing = filterTeam
    ? allMissing.filter((m) => bands.find((b) => b.id === filterTeam)?.id === filterTeam)
    : allMissing;

  const getTeamLabel = (c: Contact) =>
    !c.category || c.category === "Toutes catégories" ? "Direction club" : c.category;

  return (
    <div className="club-contacts-grid-container">
      {/* Team filter pills */}
      <div role="group" aria-label="Filtrer par équipe" className="club-team-filters">
        <button
          className={`team-filter-pill ${!filterTeam ? "is-active" : ""}`}
          onClick={() => setFilterTeam(null)}
          aria-pressed={!filterTeam}
        >
          Tout le club
        </button>
        {bands
          .filter((b) => b.category !== null)
          .map((b) => (
            <button
              key={b.id}
              className={`team-filter-pill ${filterTeam === b.id ? "is-active" : ""}`}
              onClick={() => setFilterTeam(b.id)}
              aria-pressed={filterTeam === b.id}
            >
              {b.label}
            </button>
          ))}
      </div>

      {/* Contacts grid */}
      <div className="club-contacts-grid">
        {visibleContacts.map((contact) => {
          const isOwned = acquired.includes(contact.id);

          return (
            <article
              key={contact.id}
              className={`contact-card-new tier-${contact.tier}`}
              onClick={() => onContact(contact.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") onContact(contact.id);
              }}
            >
              {/* Tags row */}
              <div className="contact-tags">
                <span className={`tier-badge tier-${contact.tier}`}>
                  {contact.tier === "premium" ? "Premium" : "Classique"}
                </span>
                {profile && <span className="compat-badge">38 % pour toi</span>}
              </div>

              {/* Central block */}
              <div className="contact-center">
                <div className="contact-avatar">
                  <span className="avatar-placeholder">👤</span>
                </div>
                <h3 className="contact-name">{contact.role}</h3>
                <span className="contact-role">{contact.role}</span>
                <span className="contact-team">{getTeamLabel(contact)}</span>
              </div>

              {/* Info rows - simplified for now */}
              <div className="contact-info-rows">
                <div className="contact-info-row">
                  <span className="info-icon">
                    <User size={16} />
                  </span>
                  <div className="info-label-value">
                    <span className="info-label">Identité</span>
                    <span className="info-value">{contact.role}</span>
                  </div>
                </div>
              </div>

              {/* Footer */}
              <div className="contact-footer">
                <div className="reliability">
                  <span className="label">Fiabilité</span>
                  <span className="value">🟢 Sûr</span>
                </div>
              </div>

              {/* Main action button */}
              {!isOwned && (
                <button className="action-button primary" onClick={(e) => { e.stopPropagation(); onContact(contact.id); }}>
                  Débloquer · 1 Moov
                </button>
              )}
              {isOwned && (
                <button className="action-button secondary" onClick={(e) => { e.stopPropagation(); }}>
                  ✓ Débloqué
                </button>
              )}
            </article>
          );
        })}

        {/* Missing contact slots */}
        {visibleMissing.map((missing, idx) => (
          <div key={`missing-${idx}`} className="contact-slot-missing">
            <span className="slot-icon">
              <Search size={20} />
            </span>
            <span className="slot-role">{missing.role}</span>
            <span className="slot-team">{missing.team}</span>
            <span className="slot-title">Contact à identifier</span>
            <span className="slot-text">Notre moteur le recherche. Il apparaîtra ici une fois vérifié.</span>
          </div>
        ))}
      </div>

      {/* Empty state */}
      {visibleContacts.length === 0 && visibleMissing.length === 0 && (
        <div className="contact-empty">
          Aucun contact pour cette équipe pour l'instant.
        </div>
      )}
    </div>
  );
}
