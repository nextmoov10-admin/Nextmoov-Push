"use client";
import { ArrowRight, BadgeCheck, ChevronRight, Lock, Mail, Phone } from "lucide-react";
import { useEffect, useState } from "react";
import type { ProofSheet } from "@/lib/server/club-proof";
import { proofLeagues } from "@/lib/proof-leagues";

/** The crest in its circle, as on the search page (same classes, without loading that page). */
function Crest({ club }: { club: { logo: string | null; initials: string } }) {
  return (
    <span className="pw-crest is-big" aria-hidden="true">
      {club.logo ? <img src={club.logo} width={96} height={96} alt="" loading="lazy" /> : club.initials}
    </span>
  );
}

/**
 * "What you unlock": one real club sheet, drawn like the search page, picked at random
 * among the sheets the server prepared already masked. Then the crests of the championships
 * the Réseau has clubs in.
 */
export function ClubProof({ sheets }: { sheets: ProofSheet[] }) {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    setIndex(Math.floor(Math.random() * sheets.length));
  }, [sheets.length]);
  const sheet = sheets[index];
  if (!sheet) return null;
  return (
    <section className="cp" aria-labelledby="cp-title">
      <div className="lp-wrap">
        <header className="cp-head" data-reveal>
          <h2 id="cp-title">Voilà exactement ce que tu débloques.</h2>
          <p>Un vrai club. Un vrai rôle. Un vrai contact.</p>
        </header>
        <article className="cp-sheet" data-reveal aria-label={`Fiche du club ${sheet.name}`}>
          <div className="pw-club">
            <Crest club={sheet} />
            <div>
              <h3>{sheet.name}</h3>
              <p className="pw-lead">
                {[sheet.level, sheet.region, `${sheet.contacts} contacts`].filter(Boolean).join(" · ")}
              </p>
            </div>
          </div>
          <ul className="pw-list">
            {sheet.locked.map((c, i) => (
              <li key={`${c.role}-${i}`}>
                <span className="cp-row">
                  <span className="pw-channel" aria-hidden="true">
                    {c.channel === "email" ? <Mail size={18} /> : <Phone size={18} />}
                  </span>
                  <span>
                    <strong>{c.role}</strong>
                    <small>{c.channel === "email" ? "E-mail" : "Téléphone"}</small>
                  </span>
                  <em>
                    <Lock size={14} aria-hidden="true" />1 Moov
                  </em>
                  <ChevronRight size={18} aria-hidden="true" />
                </span>
              </li>
            ))}
            <li className="cp-shown" data-reveal>
              <span className="cp-row">
                <span className="pw-channel" aria-hidden="true">
                  <Phone size={18} />
                </span>
                <span>
                  <strong>{sheet.shown.role}</strong>
                  <small className="cp-number" aria-label="Numéro masqué">
                    {sheet.shown.masked}
                  </small>
                </span>
                <em className="cp-verified">
                  <BadgeCheck size={15} aria-hidden="true" />
                  Vérifié
                </em>
              </span>
            </li>
          </ul>
        </article>
        <div className="cp-cta" data-reveal>
          <a className="sp-cta" href="/decouvrir/">
            Choisis le club où tu veux signer
            <ArrowRight size={20} aria-hidden="true" />
          </a>
        </div>
      </div>
      <div className="cp-leagues" aria-labelledby="cp-leagues-title">
        <p id="cp-leagues-title" className="cp-leagues-title">
          Des clubs dans {proofLeagues.length} championnats, en France et à l’étranger
        </p>
        <div className="cp-leagues-band">
          <div className="cp-leagues-track">
            {[0, 1].map((copy) => (
              <ul key={copy} aria-hidden={copy === 1 || undefined}>
                {proofLeagues.map((l) => (
                  <li key={l.crest} title={`${l.name} · ${l.country}`}>
                    <img src={l.crest} alt={copy === 1 ? "" : `${l.name} (${l.country})`} loading="lazy" decoding="async" />
                  </li>
                ))}
              </ul>
            ))}
          </div>
        </div>
        <p className="cp-leagues-legal">Logos appartenant à leurs ligues respectives. NextMoov n’est affilié à aucune d’elles.</p>
      </div>
    </section>
  );
}
