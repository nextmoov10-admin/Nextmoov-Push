import { ArrowUpRight, Mail, MapPin, Phone, Star } from "lucide-react";
import type { Contact } from "@/lib/catalogue";
import { contactChannel, contactTier } from "@/lib/network";
import { Credit } from "./ui";
import { NextMoveMascot } from "./next-move-mascot";
import { NetworkScene, networkRoleTitle } from "./network-scene";

export function ContactCard({
  contact: c,
  owned = false,
  onOpen,
}: {
  contact: Contact;
  owned?: boolean;
  onOpen: (id: string) => void;
}) {
  return (
    <article className={`connection-card tier-${c.tier} role-${c.character}`}>
      <div className="connection-art">
        <div className="connection-art-labels">
          <span className="connection-access">
            <span className="connection-stars" aria-hidden="true">
              {Array.from({ length: contactTier(c.tier).stars }, (_, i) => (
                <Star key={i} size={9} fill="currentColor" />
              ))}
            </span>
            {contactTier(c.tier).label}
          </span>
          <span className="connection-channel">
            {c.channel === "phone" ? (
              <Phone size={12} aria-hidden="true" />
            ) : (
              <Mail size={12} aria-hidden="true" />
            )}
            {contactChannel(c)}
          </span>
        </div>
        <span className="connection-role-word" aria-hidden="true">
          {networkRoleTitle(c.character)}
        </span>
        <NetworkScene role={c.character} />
        <div className="connection-character">
          <NextMoveMascot role={c.character} />
        </div>
        <span className="connection-edition" aria-hidden="true">
          NEXT MOVE <ArrowUpRight size={11} />
        </span>
      </div>
      <div className="connection-info">
        <h3>{c.role}</h3>
        <p className="connection-region">
          <MapPin size={13} aria-hidden="true" />
          {c.region}
        </p>
        <p className="connection-level">
          {c.category}
          {c.level && <span aria-hidden="true"> · </span>}
          {c.level}
        </p>
        <footer>
          {owned ? (
            <strong className="connection-free">Débloqué</strong>
          ) : c.cost === 0 ? (
            <strong className="connection-free">Gratuit</strong>
          ) : (
            <Credit amount={c.cost} />
          )}
          <button className="connection-open" onClick={() => onOpen(c.id)}>
            {owned ? "Voir le contact" : "Débloquer"}{" "}
            <span>
              <ArrowUpRight size={17} aria-hidden="true" />
            </span>
          </button>
        </footer>
      </div>
    </article>
  );
}
