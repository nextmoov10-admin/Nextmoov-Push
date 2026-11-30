import { ArrowUpRight, Mail, MapPin, Phone } from "lucide-react";
import type { Contact } from "@/lib/catalogue";
import { contactChannel, contactCompatibility, contactTier, type MatchProfile } from "@/lib/network";
import { RoleMark } from "./role-mark";
import { Credit } from "./ui";

export function ContactCard({
  contact: c,
  owned = false,
  profile,
  onOpen,
}: {
  contact: Contact;
  owned?: boolean;
  /** The player, to say how well this contact fits them. */
  profile?: MatchProfile;
  onOpen: (id: string) => void;
}) {
  const fit = profile ? contactCompatibility(c, profile) : null;
  return (
    <article className={`connection-card tier-${c.tier} role-${c.character}`} onClick={() => onOpen(c.id)}>
      <div className="connection-head">
        <RoleMark role={c.character} />
        <span className="connection-access">{contactTier(c.tier).label}</span>
        {fit !== null && (
          <span className="connection-fit" title="Compatibilité avec ton profil">
            {fit} % pour toi
          </span>
        )}
      </div>
      <div className="connection-info">
        <h3>{c.role}</h3>
        <p className="connection-level">
          {c.category}
          {c.level && <span aria-hidden="true"> · </span>}
          {c.level}
        </p>
        <ul className="connection-facts">
          <li>
            <MapPin size={14} aria-hidden="true" />
            {c.region}
          </li>
          <li>
            {c.channel === "phone" ? (
              <Phone size={14} aria-hidden="true" />
            ) : (
              <Mail size={14} aria-hidden="true" />
            )}
            {contactChannel(c)}
          </li>
        </ul>
        <footer>
          {owned ? (
            <strong className="connection-free">Débloqué</strong>
          ) : c.cost === 0 ? (
            <strong className="connection-free">Gratuit</strong>
          ) : (
            <Credit amount={c.cost} />
          )}
          <button className="connection-open">
            {owned ? "Voir le contact" : "Débloquer"}{" "}
            <span>
              <ArrowUpRight size={16} aria-hidden="true" />
            </span>
          </button>
        </footer>
      </div>
    </article>
  );
}
