import { ArrowUpRight, MapPin } from "lucide-react";
import { isAgency, type Club } from "@/lib/catalogue";
import { championshipsOf, type Championship } from "@/lib/championships";
import {
  clubCompatibility,
  clubContacts,
  clubPlace,
  clubRarity,
  clubTeams,
  lowestClubPrice,
  type ClubRarity,
  type MatchProfile,
} from "@/lib/network";
import { ClubCrest } from "./club-crest";

export type { MatchProfile } from "@/lib/network";

export function RarityStars({ rarity }: { rarity: ClubRarity }) {
  return (
    <span className="rarity" aria-label={`Rareté : ${rarity.label}, ${rarity.stars} sur 5`} role="img">
      <span className="rarity-stars" aria-hidden="true">
        {[1, 2, 3, 4, 5].map((n) => (
          <svg key={n} viewBox="0 0 24 24" className={n <= rarity.stars ? "is-on" : undefined}>
            <path d="M12 2.8l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 16.8l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" />
          </svg>
        ))}
      </span>
      <span className="rarity-label" aria-hidden="true">
        {rarity.label}
      </span>
    </span>
  );
}

/** A small arc filled to the compatibility, or a hint while the profile is empty. */
export function MatchGauge({ value, size = "sm" }: { value: number | null; size?: "sm" | "lg" }) {
  if (value === null)
    return <span className="match-gauge is-empty">Complète ton profil</span>;
  const tone = value >= 75 ? "high" : value >= 50 ? "mid" : "low";
  return (
    <span className={`match-gauge is-${tone} is-${size}`} role="img" aria-label={`${value} % compatible avec ton profil`}>
      <svg viewBox="0 0 64 38" aria-hidden="true">
        <path className="match-track" d="M6 34a26 26 0 0 1 52 0" pathLength="100" />
        <path
          className="match-fill"
          d="M6 34a26 26 0 0 1 52 0"
          pathLength="100"
          strokeDasharray={`${value} 100`}
        />
      </svg>
      <strong aria-hidden="true">{value}%</strong>
      <small aria-hidden="true">compatible</small>
    </span>
  );
}

/** The championships of an agency's players: the badge when there is one, its short name otherwise. */
export function ChampionshipBadges({ items }: { items: Championship[] }) {
  if (!items.length) return null;
  return (
    <ul className="championship-badges" aria-label="Championnats des joueurs représentés">
      {items.map((c) => (
        <li key={c.id} title={c.label}>
          {c.image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={c.image} alt={c.label} width={34} height={34} loading="lazy" />
          ) : (
            <span aria-label={c.label}>{c.short}</span>
          )}
        </li>
      ))}
    </ul>
  );
}

export function ClubCard({
  club,
  owned,
  profile,
  onOpen,
}: {
  club: Club;
  owned: number;
  profile?: MatchProfile;
  onOpen: (id: string) => void;
}) {
  const staff = clubContacts(club.id);
  const lowest = lowestClubPrice(club.id);
  const teams = clubTeams(club);
  const rarity = clubRarity(club);
  const agency = isAgency(club);
  const noun = agency ? "agent" : "contact";
  return (
    <article className={`club-card ${agency ? "is-agency" : `rarity-${rarity.tone}`}`} onClick={() => onOpen(club.id)}>
      <div className="club-card-top">
        <div className="club-card-art" aria-hidden="true">
          <ClubCrest club={club} />
        </div>
        {agency ? (
          <div className="club-card-badges">
            <span className="agency-tag">Agence</span>
          </div>
        ) : (
          <div className="club-card-badges">
            <RarityStars rarity={rarity} />
            {profile && <MatchGauge value={clubCompatibility(club, profile)} />}
          </div>
        )}
      </div>
      <div className="club-card-info">
        <h3>{club.name}</h3>
        <p className="connection-region">
          <MapPin size={13} aria-hidden="true" />
          {clubPlace(club)}
        </p>
        {agency ? (
          <>
            {club.players ? (
              <p className="agency-players">
                <strong>{club.players}</strong> joueur{club.players > 1 ? "s" : ""} représenté{club.players > 1 ? "s" : ""}
              </p>
            ) : null}
            <ChampionshipBadges items={championshipsOf(club.championships)} />
          </>
        ) : (
          teams.length > 0 && (
            <ul className="club-teams" aria-label="Catégories">
              {teams.slice(0, 4).map((team) => (
                <li key={team}>{team}</li>
              ))}
              {teams.length > 4 && <li>+{teams.length - 4}</li>}
            </ul>
          )
        )}
        <footer>
          <p className="club-card-count">
            <strong>
              {staff.length} {noun}
              {staff.length > 1 ? "s" : ""}
            </strong>
            <span className={owned > 0 || lowest === null ? "is-free" : ""}>
              {owned > 0
                ? `${owned} débloqué${owned > 1 ? "s" : ""}`
                : lowest === null
                  ? "Gratuit"
                  : `dès ${lowest} Move${lowest > 1 ? "s" : ""}`}
            </span>
          </p>
          <button className="connection-open">
            {agency ? "Voir l’agence" : "Voir le club"}{" "}
            <span>
              <ArrowUpRight size={17} aria-hidden="true" />
            </span>
          </button>
        </footer>
      </div>
    </article>
  );
}
