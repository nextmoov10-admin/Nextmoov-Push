import { ArrowUpRight, MapPin } from "lucide-react";
import type { Club } from "@/lib/catalogue";
import { clubContacts, clubPlace, clubTeams, lowestClubPrice } from "@/lib/network";
import { ClubCrest } from "./club-crest";

export function ClubCard({
  club,
  owned,
  onOpen,
}: {
  club: Club;
  owned: number;
  onOpen: (id: string) => void;
}) {
  const staff = clubContacts(club.id);
  const lowest = lowestClubPrice(club.id);
  const teams = clubTeams(club);
  return (
    <article className="club-card">
      <div className="club-card-art" aria-hidden="true">
        <ClubCrest club={club} />
      </div>
      <div className="club-card-info">
        <h3>{club.name}</h3>
        <p className="connection-region">
          <MapPin size={13} aria-hidden="true" />
          {clubPlace(club)}
        </p>
        {teams.length > 0 && (
          <ul className="club-teams" aria-label="Catégories">
            {teams.slice(0, 4).map((team) => (
              <li key={team}>{team}</li>
            ))}
            {teams.length > 4 && <li>+{teams.length - 4}</li>}
          </ul>
        )}
        <footer>
          <p className="club-card-count">
            <strong>
              {staff.length} contact{staff.length > 1 ? "s" : ""}
            </strong>
            <span className={owned > 0 || lowest === null ? "is-free" : ""}>
              {owned > 0
                ? `${owned} débloqué${owned > 1 ? "s" : ""}`
                : lowest === null
                  ? "Gratuit"
                  : `dès ${lowest} Move${lowest > 1 ? "s" : ""}`}
            </span>
          </p>
          <button className="connection-open" onClick={() => onOpen(club.id)}>
            Voir le club{" "}
            <span>
              <ArrowUpRight size={17} aria-hidden="true" />
            </span>
          </button>
        </footer>
      </div>
    </article>
  );
}
