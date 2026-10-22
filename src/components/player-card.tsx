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
  return (
    <div className={`player-card ${large ? "large" : ""}`}>
      <div className="player-card-top">
        <span className="micro-label">NEXT MOVE PLAYER</span>
        <span className="player-number">
          {profile.position.startsWith("Milieu")
            ? "MC"
            : profile.position === "Gardien"
              ? "GB"
              : profile.position === "Attaquant"
                ? "AT"
                : "JO"}
        </span>
      </div>
      <div className="player-photo">
        <img
          src="/images/football-dusk.webp"
          alt="Illustration d’un joueur sur le terrain"
        />
        <span className="player-frame" />
        <span className="player-photo-label">PROFIL DÉMO</span>
      </div>
      <div className="player-card-name">
        <span>{profile.firstName}</span>
        <strong>{profile.lastName || "Ton nom"}</strong>
        <p>
          {profile.position} <span>•</span> {profile.age} ans
        </p>
      </div>
      <div className="player-card-details">
        <div>
          <span>CLUB ACTUEL</span>
          <strong>{profile.club || "À renseigner"}</strong>
        </div>
        <div>
          <span>NIVEAU</span>
          <strong>{profile.level}</strong>
        </div>
      </div>
      <button className="player-card-link" onClick={onEdit}>
        Voir mon profil <ArrowUpRight size={16} />
      </button>
    </div>
  );
}
