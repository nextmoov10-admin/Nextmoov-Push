import { ArrowUpRight, MapPin } from "lucide-react";
import type { Club } from "@/lib/catalogue";
import { clubContacts, clubPlace, clubTeams, lowestClubPrice } from "@/lib/network";
import { ClubCrest } from "./club-crest";
import { NextMoveMascot } from "./next-move-mascot";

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
  return (
    <article className="club-card">
      <div className="club-card-art" aria-hidden="true">
        <ClubCrest club={club} />
        <div className="club-card-staff">
          {staff.slice(0, 3).map((c) => (
            <NextMoveMascot key={c.id} role={c.character} />
          ))}
        </div>
      </div>
      <div className="club-card-info">
        <h3>{club.name}</h3>
        <p className="connection-region">
          <MapPin size={13} aria-hidden="true" />
          {clubPlace(club)}
        </p>
        <p className="connection-level">{clubTeams(club).join(" · ")}</p>
        <footer>
          <p className="club-card-count">
            <strong>
              {staff.length} contact{staff.length > 1 ? "s" : ""}
            </strong>
            <span>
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
