import { ArrowUpRight, Bookmark } from "lucide-react";
import type { Opportunity } from "@/lib/demo";
import { OpportunityDeadline } from "./opportunity-deadline";

const positionCodes: Record<string, string> = {
  Milieu: "MIL",
  Défenseur: "DEF",
  Gardien: "GB",
  "Tous postes": "TOUS",
};

function positionCode(position: string) {
  return positionCodes[position] ?? position.slice(0, 3).toUpperCase();
}

export function OpportunityFifaCard({
  opp,
  now,
  saved,
  onSave,
  onOpen,
}: {
  opp: Opportunity;
  now: number | null;
  saved: boolean;
  onSave: () => void;
  onOpen: () => void;
}) {
  return (
    <article className="opportunity-card opportunity-fifa">
      <div className="fifa-inner">
        <div className="fifa-art">
          <img src={opp.image} width={1100} height={733} alt="" />
          <div className="fifa-rating">
            <strong>{opp.cost}</strong>
            <small>{opp.cost > 1 ? "MOVES" : "MOVE"}</small>
            <span>{positionCode(opp.position)}</span>
          </div>
          <button
            className={`save-button ${saved ? "saved" : ""}`}
            aria-label={`${saved ? "Retirer" : "Ajouter"} ${opp.club} ${saved ? "des" : "aux"} favoris`}
            aria-pressed={saved}
            onClick={onSave}
          >
            <Bookmark size={18} fill={saved ? "currentColor" : "none"} />
          </button>
          <span className="opportunity-image-note">Visuel d’illustration</span>
        </div>
        <div className="fifa-body">
          <span className="fifa-type">
            <i />
            {opp.type}
          </span>
          <h3>{opp.title}</h3>
          <p className="fifa-club">
            {opp.club} · {opp.level}
          </p>
          <dl className="fifa-stats">
            <div>
              <dd>{opp.city}</dd>
              <dt>Lieu</dt>
            </div>
            <div>
              <dd>{opp.date}</dd>
              <dt>Date</dt>
            </div>
            <div>
              <dd>{opp.spots}</dd>
              <dt>{opp.spots > 1 ? "Retenus" : "Retenu"}</dt>
            </div>
          </dl>
          <OpportunityDeadline closesAt={opp.closesAt} now={now} />
          <button className="fifa-details" onClick={onOpen}>
            Découvrir
            <ArrowUpRight size={15} />
          </button>
        </div>
      </div>
    </article>
  );
}

/** A decorative neighbour, peeking out behind the current card. */
export function OpportunityPeek({
  opp,
  side,
}: {
  opp: Opportunity;
  side: "left" | "right";
}) {
  return (
    <div className={`swipe-peek ${side}`} aria-hidden="true">
      <div className="fifa-inner">
        <div className="fifa-art">
          <img src={opp.image} width={1100} height={733} alt="" />
          <div className="fifa-rating">
            <strong>{opp.cost}</strong>
            <small>{opp.cost > 1 ? "MOVES" : "MOVE"}</small>
            <span>{positionCode(opp.position)}</span>
          </div>
        </div>
        <div className="fifa-body">
          <span className="fifa-type">
            <i />
            {opp.type}
          </span>
          <p className="swipe-peek-title">{opp.title}</p>
          <p className="fifa-club">{opp.club}</p>
        </div>
      </div>
    </div>
  );
}
