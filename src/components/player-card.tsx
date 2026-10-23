"use client";
import { useState } from "react";
import { ArrowUpRight, Check, LockKeyhole } from "lucide-react";
import type { Profile } from "@/lib/demo";
import type { CardStyle } from "@/lib/career";

export function ProfileCard({
  profile,
  large = false,
  onEdit,
  style = "volt",
  onStyle,
  xp = 0,
}: {
  profile: Profile;
  large?: boolean;
  onEdit: () => void;
  style?: CardStyle;
  onStyle?: (s: CardStyle) => void;
  xp?: number;
}) {
  const [face, setFace] = useState<"card" | "pitch">("card");
  const position = profile.position.startsWith("Milieu")
    ? "MC"
    : profile.position === "Gardien"
      ? "GB"
      : profile.position === "Attaquant"
        ? "AT"
        : profile.position.startsWith("Défenseur")
          ? "DF"
          : "JO";
  const markerY =
    position === "GB"
      ? 85
      : position === "DF"
        ? 68
        : position === "MC"
          ? 47
          : 26;
  return (
    <div
      className={`player-card career-player ${large ? "large" : ""} skin-${style}`}
    >
      <div
        className="card-view-tabs"
        role="group"
        aria-label="Vue de la carte joueur"
      >
        <button aria-pressed={face === "card"} onClick={() => setFace("card")}>
          Ma carte
        </button>
        <button
          aria-pressed={face === "pitch"}
          onClick={() => setFace("pitch")}
        >
          Mon poste
        </button>
        <span>26 / 27</span>
      </div>
      <div className="fut-card">
        <div className="fut-card-header">
          <span>
            NM<span>ORIGINALS</span>
          </span>
          <span className="card-edition">26—27</span>
        </div>
        <div className="fut-art">
          <svg
            className="card-connection"
            viewBox="0 0 260 180"
            fill="none"
            aria-hidden="true"
          >
            <path d="M-20 164H54Q68 164 76 151L153 28Q162 14 179 14H270" />
            <circle cx="54" cy="164" r="10" />
            <circle cx="179" cy="14" r="10" />
          </svg>
          {face === "card" ? (
            <>
              <div className="fut-position">
                <strong>{position}</strong>
                <span>
                  {profile.foot === "Droit"
                    ? "PIED DROIT"
                    : profile.foot === "Gauche"
                      ? "PIED GAUCHE"
                      : profile.foot}
                </span>
              </div>
              <div className="kit-art" aria-hidden="true">
                <svg viewBox="0 0 200 220" fill="none">
                  <path
                    className="kit-shirt"
                    d="M65 18 34 29 5 70 37 94 51 77 43 201Q100 217 157 201L149 77 163 94 195 70 166 29 135 18 118 35H82Z"
                  />
                  <path
                    className="kit-seam"
                    d="m34 29 32 39-15 9m115-48-32 39 15 9M65 18l17 17h36l17-17M81 35v165m38-165v165"
                  />
                  <path
                    className="kit-collar"
                    d="m65 18 17 17h36l17-17-16-4q-19 22-38 0z"
                  />
                </svg>
                <span>
                  {profile.firstName[0]}
                  {profile.lastName[0]}
                </span>
                <img src="/images/brand-icon.png" alt="" />
              </div>
            </>
          ) : (
            <div
              className="player-pitch"
              aria-label={`Poste déclaré : ${profile.position}`}
            >
              <div className="pitch-boundary">
                <i />
                <b />
                <em />
              </div>
              <div className="pitch-marker" style={{ top: `${markerY}%` }}>
                <span>{position}</span>
                <i />
              </div>
              <span className="pitch-caption">TON POSTE PRINCIPAL</span>
            </div>
          )}
        </div>
        <div className="fut-name">
          <span>{profile.firstName}</span>
          <strong>{profile.lastName || "Ton nom"}</strong>
          <p>
            {profile.club || "Club à renseigner"} · {profile.level}
          </p>
        </div>
        <dl className="fut-stats">
          {[
            [profile.matches || "—", "MATCHS"],
            [profile.goals || "—", "BUTS"],
            [profile.assists || "—", "PASSES D."],
            [profile.age, "ÂGE"],
            [profile.height ? `${profile.height}` : "—", "TAILLE CM"],
            [position, "POSTE"],
          ].map(([value, label]) => (
            <div key={label}>
              <dd>{value}</dd>
              <dt>{label}</dt>
            </div>
          ))}
        </dl>
        <p className="fut-data-note">Statistiques déclarées · saison 26/27</p>
        <div className="fut-card-bottom">
          <span>MAKE YOUR MOVE</span>
          <span>↗</span>
        </div>
      </div>
      {onStyle && (
        <div className="card-customizer">
          <span>STYLE DE CARTE</span>
          <div role="group" aria-label="Style de carte">
            {(
              [
                ["volt", "Volt"],
                ["carbon", "Carbone"],
                ["ice", "Glace"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                className={`skin-choice choice-${id}`}
                aria-label={
                  id === "ice" && xp < 200
                    ? "Glace, déblocage à 200 XP"
                    : `Style ${label}`
                }
                aria-pressed={style === id}
                title={id === "ice" && xp < 200 ? "Débloqué à 200 XP" : label}
                disabled={id === "ice" && xp < 200}
                onClick={() => onStyle(id)}
              >
                {id === "ice" && xp < 200 ? (
                  <LockKeyhole size={12} />
                ) : style === id ? (
                  <Check size={12} />
                ) : (
                  <span />
                )}
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      <button className="player-card-link" onClick={onEdit}>
        {large ? "Modifier mon profil" : "Voir mon profil"}
        <ArrowUpRight size={18} />
      </button>
    </div>
  );
}
