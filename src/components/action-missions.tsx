"use client";
import { ArrowUpRight, Check, MessageCircle, Target, Zap } from "lucide-react";
import { actionMissions, missionReady, type MissionId } from "@/lib/career";
import type { DemoState } from "@/lib/demo";

export function ActionMissions({
  state,
  onMission,
  onClaim,
}: {
  state: DemoState;
  onMission: (id: MissionId) => void;
  onClaim: (id: MissionId) => void;
}) {
  return (
    <section
      className="action-missions"
      aria-labelledby="action-missions-title"
    >
      <div className="action-missions-heading">
        <div>
          <span className="eyebrow">MODE CARRIÈRE / CHAPITRE 02</span>
          <h2 id="action-missions-title">À toi de faire le prochain move.</h2>
        </div>
        <span className="action-missions-stamp" aria-hidden="true">
          LET’S
          <br />
          GO ↗
        </span>
      </div>
      <p className="action-missions-intro">
        Ton profil est le point de départ. Une candidature ou une conversation
        peut ouvrir la suite.
      </p>
      <div className="action-missions-grid">
        {actionMissions.map((m) => {
          const claimed = state.career.claimed.includes(m.id);
          const ready = missionReady(state, m.id);
          const Icon = m.id === "application" ? Target : MessageCircle;
          return (
            <article
              className={`action-mission ${claimed ? "claimed" : ""}`}
              key={m.id}
            >
              <div className="action-mission-top">
                <Icon size={21} />
                <span>
                  <Zap size={13} /> +{m.xp} XP
                </span>
              </div>
              <h3>{m.title}</h3>
              <p>{m.description}</p>
              <small>{m.costNote}</small>
              <button
                className="button"
                disabled={claimed}
                onClick={() => (ready ? onClaim(m.id) : onMission(m.id))}
                aria-label={
                  claimed
                    ? `${m.title} : XP récupérés`
                    : ready
                      ? `Récupérer ${m.xp} XP : ${m.title}`
                      : m.action
                }
              >
                {claimed
                  ? "Mission validée"
                  : ready
                    ? `Récupérer ${m.xp} XP`
                    : m.id === "outreach" && state.unlocked.length > 0
                      ? "Suivre mon premier contact"
                      : m.action}
                {claimed ? <Check size={17} /> : <ArrowUpRight size={17} />}
              </button>
            </article>
          );
        })}
      </div>
      <p className="action-missions-note">
        Chaque mission se valide une seule fois. Recharger des Moves ne rapporte
        pas d’XP.
      </p>
    </section>
  );
}
