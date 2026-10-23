"use client";
import {
  ArrowUpRight,
  Bookmark,
  Check,
  ChevronDown,
  FileText,
  Flag,
  GraduationCap,
  LockKeyhole,
  Shield,
  UserRound,
  Zap,
} from "lucide-react";
import {
  careerXp,
  preparationXp,
  preparationMissions,
  missionReady,
  type MissionId,
} from "@/lib/career";
import type { DemoState } from "@/lib/demo";
const icons = {
  profile: UserRound,
  favorite: Bookmark,
  cv: FileText,
  guide: GraduationCap,
};
export function CareerHub({
  state,
  onMission,
  onClaim,
  celebration,
}: {
  state: DemoState;
  onMission: (id: MissionId) => void;
  onClaim: (id: MissionId) => void;
  celebration: string;
}) {
  const xp = preparationXp(state.career);
  const totalXp = careerXp(state.career);
  const completed = preparationMissions.filter((m) =>
    state.career.claimed.includes(m.id),
  ).length;
  return (
    <section className="career-hub" aria-labelledby="career-title">
      <div className="career-header">
        <div>
          <span className="eyebrow">MODE CARRIÈRE / CHAPITRE 01</span>
          <h2 id="career-title">Mes objectifs de préparation</h2>
          <p className="career-intro">
            Prépare tes démarches et gagne des XP pour personnaliser ta carte.
          </p>
        </div>
        <span className="chapter-count">
          {completed}
          <span> / 04</span>
        </span>
      </div>
      <div className="career-level">
        <div
          className="level-emblem"
          aria-label={`${completed} objectifs de préparation validés`}
        >
          <Shield aria-hidden="true" />
          <strong>{completed}</strong>
        </div>
        <div className="level-track">
          <div>
            <strong>Ton dossier prend forme</strong>
            <span data-testid="career-xp">
              {xp} <small>/ 300 XP</small>
            </span>
          </div>
          <div
            className="xp-track"
            role="progressbar"
            aria-label="Expérience du chapitre"
            aria-valuenow={xp}
            aria-valuemin={0}
            aria-valuemax={300}
          >
            <i style={{ width: `${xp / 3}%` }} />
          </div>
          <p>
            {xp === 300
              ? "Chapitre terminé. Ta préparation continue sur le terrain."
              : `${completed} objectif${completed > 1 ? "s" : ""} sur 4 validé${completed > 1 ? "s" : ""}.`}
          </p>
        </div>
      </div>
      <details className="mission-details">
        <summary>
          <span>Les 4 objectifs</span>
          <span>
            {completed} / 4 validés <ChevronDown size={16} />
          </span>
        </summary>
        <div className="mission-list">
          {preparationMissions.map((m, i) => {
            const claimed = state.career.claimed.includes(m.id);
            const ready = missionReady(state, m.id);
            const Icon = icons[m.icon];
            return (
              <div
                className={`mission-row ${claimed ? "claimed" : ready ? "ready" : ""}`}
                key={m.id}
              >
                <span className="mission-icon">
                  {claimed ? <Check size={18} /> : <Icon size={18} />}
                </span>
                <div className="mission-copy">
                  <span className="mission-number">OBJECTIF 0{i + 1}</span>
                  <h3>{m.title}</h3>
                  <p>{m.description}</p>
                </div>
                <span className="mission-xp">
                  <Zap size={12} />+{m.xp} XP
                </span>
                <button
                  className={`mission-action ${ready && !claimed ? "claim" : ""}`}
                  disabled={claimed}
                  onClick={() => (ready ? onClaim(m.id) : onMission(m.id))}
                  aria-label={
                    claimed
                      ? `${m.title} : XP récupérés`
                      : ready
                        ? `Récupérer ${m.xp} XP : ${m.title}`
                        : `${m.action} : ${m.title}`
                  }
                >
                  {claimed ? "Validé" : ready ? "Récupérer" : m.action}
                  {claimed ? <Check size={14} /> : <ArrowUpRight size={15} />}
                </button>
              </div>
            );
          })}
        </div>
      </details>
      <div className={`career-reward ${totalXp >= 200 ? "unlocked" : ""}`}>
        <span>
          {totalXp >= 200 ? <Shield size={22} /> : <LockKeyhole size={20} />}
        </span>
        <div>
          <strong>
            {totalXp >= 200
              ? "Style Glace débloqué"
              : "La prochaine récompense"}
          </strong>
          <p>
            {totalXp >= 200
              ? "Personnalise ta carte avec ton nouveau style."
              : "200 XP · Débloque le style Glace pour ta carte."}
          </p>
        </div>
        <span className="reward-chip" aria-hidden="true">
          NM
        </span>
      </div>
      <p className="xp-explainer">
        Les XP mesurent ton activité sur NEXT MOVE, pas ton niveau sportif.
      </p>
      <div
        className={`career-celebration ${celebration ? "visible" : ""}`}
        role="status"
        aria-live="polite"
      >
        {celebration && (
          <>
            <Flag size={20} />
            <span>{celebration}</span>
            <i aria-hidden="true" />
            <i aria-hidden="true" />
            <i aria-hidden="true" />
          </>
        )}
      </div>
    </section>
  );
}
