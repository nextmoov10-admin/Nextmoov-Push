import { ArrowUpRight } from "lucide-react";
import type { Profile } from "@/lib/demo";

export function ProfileCard({
  profile,
  large = false,
  onEdit,
}: {
  profile: Profile;
  large?: boolean;
  onEdit: () => void;
}) {
  const position = profile.position.startsWith("Milieu")
    ? "MC"
    : profile.position === "Gardien"
      ? "GB"
      : profile.position === "Attaquant"
        ? "AT"
        : profile.position.startsWith("Défenseur")
          ? "DF"
          : "JO";
  return (
    <div className={`player-card ${large ? "large" : ""}`}>
      <div className="player-card-top">
        <span>
          NEXT MOVE
          <br />
          <b>PLAYER CARD</b>
        </span>
        <span className="player-card-season">
          26
          <br />
          27
        </span>
      </div>
      <div className="player-identity-art" aria-hidden="true">
        <span className="player-position">{position}</span>
        <span className="player-monogram">
          {profile.firstName[0]}
          {profile.lastName[0]}
        </span>
        <span className="player-identity-line" />
      </div>
      <div className="player-card-name">
        <span>{profile.firstName}</span>
        <strong>{profile.lastName || "Ton nom"}</strong>
        <p>
          {profile.position} · {profile.age} ans
        </p>
      </div>
      <div className="player-card-details">
        <div>
          <span>CLUB</span>
          <strong>{profile.club || "À renseigner"}</strong>
        </div>
        <div>
          <span>NIVEAU</span>
          <strong>{profile.level}</strong>
        </div>
      </div>
      <button className="player-card-link" onClick={onEdit}>
        {large ? "Modifier mon profil" : "Voir mon profil"}
        <ArrowUpRight size={18} />
      </button>
    </div>
  );
}
