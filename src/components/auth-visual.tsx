import { Check, Phone } from "lucide-react";
import { MoveCoin } from "./move-coin";
import { clubs, contacts } from "@/lib/catalogue";
import { clubContacts, clubPlace } from "@/lib/network";
import { ClubCrest } from "./club-crest";

/** The product's promise in one picture: a club, a move, a contact. Real clubs and prices. */
export function AuthVisual() {
  const club =
    clubs.find((c) => c.logo && clubContacts(c.id).some((x) => x.cost > 0)) ??
    clubs.find((c) => clubContacts(c.id).some((x) => x.cost > 0)) ??
    clubs[0];
  const contact = clubContacts(club.id).find((c) => c.cost > 0) ?? clubContacts(club.id)[0];
  const regions = new Set(clubs.map((c) => c.region)).size;
  return (
    <>
      <div className="auth-visual" aria-hidden="true">
        <svg viewBox="0 0 560 360" fill="none" preserveAspectRatio="xMidYMid meet">
          <path className="av-mark" d="M0 300H560M0 60H560" />
          <circle className="av-mark" cx="280" cy="180" r="92" />
          <path className="av-mark" d="M280 0V360" />
          <path
            className="av-line"
            pathLength="1"
            d="M56 300C170 300 170 170 280 170S400 70 500 56"
          />
          <circle className="av-dot" cx="56" cy="300" r="7" />
          <circle className="av-dot av-dot-end" cx="500" cy="56" r="7" />
        </svg>
        <div className="av-card av-club">
          <ClubCrest club={club} />
          <span>
            <strong>{club.name}</strong>
            <small>{clubPlace(club)}</small>
          </span>
        </div>
        <div className="av-card av-moves">
          <MoveCoin size={18} />
          <strong>{contact.cost} Moves</strong>
        </div>
        <div className="av-card av-contact">
          <span className="av-ok">
            <Check size={15} /> Contact débloqué
          </span>
          <strong>{contact.role}</strong>
          <small>
            <Phone size={13} /> •• •• •• •• ••
          </small>
        </div>
      </div>
      <ul className="auth-proof">
        <li>
          <strong>{clubs.length}</strong> clubs
        </li>
        <li>
          <strong>{contacts.length}</strong> contacts
        </li>
        <li>
          <strong>{regions}</strong> régions
        </li>
      </ul>
    </>
  );
}
