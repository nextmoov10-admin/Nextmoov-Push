import { Check, Phone } from "lucide-react";
import { MoveCoin } from "./move-coin";
import { clubPlace, regionCount } from "@/lib/network";
import { serverCatalogue } from "@/lib/server/content";
import { ClubCrest } from "./club-crest";

/**
 * The product's promise in one picture: a club, a move, a contact. Real clubs, prices and figures,
 * read from what the team published (the page is rebuilt at most every five minutes).
 */
export async function AuthVisual() {
  const { clubs, contacts } = await serverCatalogue();
  const staff = (id: string) => contacts.filter((c) => c.clubId === id);
  const paying = contacts.find((c) => c.cost > 0 && clubs.some((k) => k.id === c.clubId && k.logo)) ?? contacts.find((c) => c.cost > 0) ?? contacts[0];
  const club = clubs.find((c) => c.id === paying?.clubId) ?? clubs[0];
  if (!club) return null;
  const contact = paying ?? staff(club.id)[0] ?? { cost: 1, role: "Entraîneur" };
  const regions = regionCount(clubs);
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
          <strong>{contact.cost} Moov{contact.cost > 1 ? "s" : ""}</strong>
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
