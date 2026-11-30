"use client";
import { useState, type PointerEvent } from "react";
import { PlayerInitials } from "./role-mark";
import { ArrowUpRight, Camera, Check, Download, LockKeyhole } from "lucide-react";
import type { Profile } from "@/lib/demo";
import type { CardStyle } from "@/lib/career";

export function ProfileCard({
  profile,
  large = false,
  onEdit,
  onPhoto,
  style = "volt",
  onStyle,
  xp = 0,
  canExport = true,
  onExported,
}: {
  profile: Profile;
  large?: boolean;
  onEdit: () => void;
  onPhoto: () => void;
  style?: CardStyle;
  onStyle?: (s: CardStyle) => void;
  xp?: number;
  /** False hides the way to the picture; it is open to every player by default. */
  canExport?: boolean;
  onExported?: (ok: boolean) => void;
}) {
  const [exporting, setExporting] = useState(false);
  const save = async () => {
    setExporting(true);
    try {
      const { exportCard } = await import("@/lib/card-image");
      onExported?.(await exportCard(profile));
    } catch {
      onExported?.(false);
    } finally {
      setExporting(false);
    }
  };
  const [face, setFace] = useState<"card" | "pitch">("card");
  // The card leans toward the pointer. Touch and reduced motion keep it still.
  const tilt = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse") return;
    const box = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width;
    const y = (e.clientY - box.top) / box.height;
    e.currentTarget.style.setProperty("--tilt-x", `${(0.5 - y) * 7}deg`);
    e.currentTarget.style.setProperty("--tilt-y", `${(x - 0.5) * 7}deg`);
    e.currentTarget.style.setProperty("--glare-x", `${x * 100}%`);
    e.currentTarget.style.setProperty("--glare-y", `${y * 100}%`);
  };
  const untilt = (e: PointerEvent<HTMLDivElement>) => {
    for (const name of ["--tilt-x", "--tilt-y", "--glare-x", "--glare-y"])
      e.currentTarget.style.removeProperty(name);
  };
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
      <div className="fut-card" onPointerMove={tilt} onPointerLeave={untilt}>
        <div className="fut-card-header">
          <img
            className="card-wordmark"
            src="/images/brand-nextmoov.webp"
            alt="NextMoov"
          />
          <span className="card-edition">26—27</span>
        </div>
        <div className="fut-art">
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
              {profile.photo ? (
                <img
                  className="player-portrait"
                  src={profile.photo}
                  alt={`Portrait de ${profile.firstName} ${profile.lastName}`}
                />
              ) : (
                <div className="player-default-portrait" aria-hidden="true">
                  <PlayerInitials
                    firstName={profile.firstName}
                    lastName={profile.lastName}
                  />
                </div>
              )}
              <button className="portrait-edit" onClick={onPhoto}>
                <Camera size={13} />
                {profile.photo ? "Changer ma photo" : "Ajouter ma photo"}
              </button>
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
                ["volt", "Vert"],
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
      {large && (
        <>
          <button className="player-card-export" disabled={!canExport || exporting} onClick={() => void save()}>
            {canExport ? <Download size={16} aria-hidden="true" /> : <LockKeyhole size={15} aria-hidden="true" />}
            {exporting ? "Préparation…" : "Télécharger ma carte en image"}
          </button>
          {!canExport && (
            <p className="player-card-locked">Débloque ton premier contact pour partager ta carte.</p>
          )}
        </>
      )}
      <button className="player-card-link" onClick={onEdit}>
        {large ? "Modifier mon profil" : "Voir mon profil"}
        <ArrowUpRight size={18} />
      </button>
    </div>
  );
}
