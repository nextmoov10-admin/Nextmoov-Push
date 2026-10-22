import {
  ArrowUpRight,
  Bookmark,
  CalendarDays,
  Check,
  Flag,
  MapPin,
  UsersRound,
} from "lucide-react";
import type { Opportunity } from "@/lib/demo";
import { Badge, Credit } from "./ui";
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
      <div className={`opportunity-art ${opp.color}`}>
        <div className="pitch-lines">
          <span />
          <i />
        </div>
        <div className="art-top">
          <Badge color="glass">
            {opp.type === "Stage" ? (
              <UsersRound size={12} />
            ) : (
              <Flag size={12} />
            )}{" "}
            {opp.type}
          </Badge>
          <button
            className={`save-button ${saved ? "saved" : ""}`}
            aria-label={`${saved ? "Retirer" : "Ajouter"} ${opp.club} ${saved ? "des" : "aux"} favoris`}
            aria-pressed={saved}
            onClick={onSave}
          >
            <Bookmark size={17} fill={saved ? "currentColor" : "none"} />
          </button>
        </div>
        <div className="club-crest">
          {opp.initials}
          <span>FOOTBALL</span>
        </div>
        <span className="art-level">{opp.level}</span>
      </div>
      <div className="opportunity-body">
        <div className="opportunity-location">
          <MapPin size={12} />
          {opp.city} · {opp.region}
        </div>
        <h3>
          <button onClick={onOpen}>{opp.title}</button>
        </h3>
        <p className="club-name">
          {opp.club} <span>·</span> {opp.position}
        </p>
        <div className="opportunity-meta">
          <span>
            <CalendarDays size={13} />
            {opp.date}
          </span>
          <span>
            <UsersRound size={13} />
            {opp.spots} places
          </span>
        </div>
        <div className="opportunity-bottom">
          <Credit amount={opp.cost} />
          <button
            className={`card-cta ${applied ? "applied" : ""}`}
            onClick={onOpen}
          >
            {applied ? "Candidature envoyée" : "Découvrir"}{" "}
            {applied ? <Check size={14} /> : <ArrowUpRight size={16} />}
          </button>
        </div>
      </div>
    </article>
  );
}
