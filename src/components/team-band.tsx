"use client";
import type { MatchProfile } from "@/lib/network";
import { useEffect, useRef, useState } from "react";
import {
  Activity,
  Building2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Search,
  UsersRound,
} from "lucide-react";
import type { TeamBand } from "@/lib/network";
import { ContactCard } from "./contact-card";

const placeholderIcon = (role: string) =>
  /kin/i.test(role) ? Activity : ClipboardList;

/** One team of a club: its contacts side by side, then the roles still missing. */
export function TeamBandRow({
  band,
  acquired,
  onContact,
  profile,
  noun = "contact",
}: {
  band: TeamBand;
  acquired: string[];
  onContact: (id: string) => void;
  profile?: MatchProfile;
  /** What the people of this band are called: « contact » at a club, « agent » at an agency. */
  noun?: string;
}) {
  const track = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: true, end: true });
  const sync = () => {
    const el = track.current;
    if (!el) return;
    setEdges({
      start: el.scrollLeft <= 1,
      end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 1,
    });
  };
  useEffect(() => {
    sync();
    window.addEventListener("resize", sync);
    return () => window.removeEventListener("resize", sync);
  }, []);
  const move = (direction: 1 | -1) => {
    const el = track.current;
    if (!el) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({ left: direction * el.clientWidth * 0.8, behavior: calm ? "auto" : "smooth" });
  };
  const count = band.contacts.length;
  const Icon = band.category === null ? Building2 : UsersRound;
  const titleId = `band-${band.id}`;
  return (
    <section
      className={`team-band${count === 0 ? " is-empty" : ""}`}
      aria-labelledby={titleId}
    >
      <header className="team-band-head">
        <Icon size={22} aria-hidden="true" />
        <div>
          <h3 id={titleId}>{band.label}</h3>
          <p>
            {count
              ? `${count} ${noun}${count > 1 ? "s" : ""}`
              : "Aucun contact pour l’instant"}
          </p>
        </div>
      </header>
      <div className="team-band-body">
        <div
          className="team-band-track"
          ref={track}
          onScroll={sync}
          role="region"
          aria-label={`Contacts ${band.label}`}
          tabIndex={0}
        >
          {band.contacts.map((c) => (
            <ContactCard
              key={c.id}
              contact={c}
              owned={acquired.includes(c.id)}
              profile={profile}
              onOpen={onContact}
            />
          ))}
          {band.missing.map((role) => {
            const Missing = placeholderIcon(role);
            return (
              <div className="team-band-missing" key={role}>
                <span className="role-mark" aria-hidden="true">
                  <Missing size={20} strokeWidth={1.75} />
                </span>
                <strong>{role}</strong>
                <span className="team-band-pending">
                  <Search size={13} aria-hidden="true" />
                  Contact à identifier
                </span>
              </div>
            );
          })}
        </div>
        {!(edges.start && edges.end) && (
          <div className="team-band-arrows">
            <button
              aria-label={`Contacts précédents, ${band.label}`}
              disabled={edges.start}
              onClick={() => move(-1)}
            >
              <ChevronLeft size={18} aria-hidden="true" />
            </button>
            <button
              aria-label={`Contacts suivants, ${band.label}`}
              disabled={edges.end}
              onClick={() => move(1)}
            >
              <ChevronRight size={18} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
