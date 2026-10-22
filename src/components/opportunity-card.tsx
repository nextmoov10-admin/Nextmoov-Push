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

export function OpportunityCard({
  opp,
  saved,
  applied,
  onSave,
  onOpen,
}: {
  opp: Opportunity;
  saved: boolean;
  applied: boolean;
  onSave: () => void;
  onOpen: () => void;
}) {
  return (
    <article className="opportunity-card">
      <div className="opportunity-card-top">
        <span className="opportunity-type">
          <i />
          {opp.type}
        </span>
        <button
          className={`save-button ${saved ? "saved" : ""}`}
          aria-label={`${saved ? "Retirer" : "Ajouter"} ${opp.club} ${saved ? "des" : "aux"} favoris`}
          aria-pressed={saved}
          onClick={onSave}
        >
          <Bookmark size={18} fill={saved ? "currentColor" : "none"} />
        </button>
      </div>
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
          <button onClick={onOpen}>{opp.title}</button>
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
            {opp.spots} places disponibles
          </span>
        </div>
        <div className="opportunity-bottom">
          <Credit amount={opp.cost} />
          <button
            className={`card-cta ${applied ? "applied" : ""}`}
            onClick={onOpen}
          >
            {applied ? "Candidature envoyée" : "Découvrir"}
            {applied ? <Check size={15} /> : <ArrowUpRight size={18} />}
          </button>
        </div>
      </div>
    </article>
  );
}
