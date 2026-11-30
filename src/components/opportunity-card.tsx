import {
  ArrowUpRight,
  Bookmark,
  CalendarDays,
  Check,
  MapPin,
  UsersRound,
} from "lucide-react";
import type { Opportunity } from "@/lib/demo";
import { Credit } from "./ui";
import { OpportunityDeadline } from "./opportunity-deadline";
import { opportunityTiming } from "@/lib/opportunity-time";

export function OpportunityCard({
  opp,
  now,
  saved,
  applied,
  onSave,
  onOpen,
}: {
  opp: Opportunity;
  now: number | null;
  saved: boolean;
  applied: boolean;
  onSave: () => void;
  onOpen: () => void;
}) {
  const closed = now !== null && opportunityTiming(opp.closesAt, now).closed;
  return (
    <article
      className={`opportunity-card with-cover ${closed ? "is-closed" : ""}`}
      // The whole card opens, not only its button.
      onClick={onOpen}
    >
      <div className="opportunity-visual">
        <img
          src={opp.image}
          width={1100}
          height={733}
          alt=""
          loading="lazy"
          decoding="async"
        />
        <div className="opportunity-card-top">
          <span className="opportunity-type">
            <i />
            {opp.type}
          </span>
          <button
            className={`save-button ${saved ? "saved" : ""}`}
            aria-label={`${saved ? "Retirer" : "Ajouter"} ${opp.club} ${saved ? "des" : "aux"} favoris`}
            aria-pressed={saved}
            onClick={(e) => {
              e.stopPropagation();
              onSave();
            }}
          >
            <Bookmark size={18} fill={saved ? "currentColor" : "none"} />
          </button>
        </div>
        <span className="opportunity-image-note">Visuel d’illustration</span>
      </div>
      <OpportunityDeadline closesAt={opp.closesAt} now={now} />
      <div className="opportunity-body">
        <div className="opportunity-club">
          <span className="club-monogram" aria-hidden="true">
            {opp.initials}
          </span>
          <div>
            <span>{opp.club}</span>
            <small>{opp.level}</small>
          </div>
        </div>
        <h3>
          <button>{opp.title}</button>
        </h3>
        <p className="opportunity-position">{opp.position}</p>
        <div className="opportunity-facts">
          <span>
            <MapPin size={14} />
            {opp.city} · {opp.region}
          </span>
          <span>
            <CalendarDays size={14} />
            {opp.date}
          </span>
          <span>
            <UsersRound size={14} />
            {opp.spots} joueur{opp.spots > 1 ? "s" : ""} retenu
            {opp.spots > 1 ? "s" : ""}
          </span>
        </div>
        <div className="opportunity-bottom">
          <Credit amount={opp.cost} />
          <button
            className={`card-cta ${applied ? "applied" : ""}`}
          >
            {applied
              ? "Candidature envoyée"
              : closed
                ? "Voir les détails"
                : "Découvrir"}
            {applied ? <Check size={15} /> : <ArrowUpRight size={18} />}
          </button>
        </div>
      </div>
    </article>
  );
}
