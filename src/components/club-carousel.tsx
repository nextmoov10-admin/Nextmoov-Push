"use client";

import { useRef, useState } from "react";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import type { Club } from "@/lib/catalogue";
import { ClubCard, type MatchProfile } from "./club-card";

export function ClubCarousel({
  items,
  ownedByClub,
  profile,
  onOpen,
  onAll,
}: {
  items: Club[];
  profile?: MatchProfile;
  ownedByClub: (id: string) => number;
  onOpen: (id: string) => void;
  onAll: () => void;
}) {
  const track = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: true, end: false });
  const syncEdges = () => {
    const el = track.current;
    if (!el) return;
    setEdges({
      start: el.scrollLeft <= 1,
      end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 1,
    });
  };
  const move = (direction: 1 | -1) => {
    const el = track.current;
    if (!el) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({
      left: direction * el.clientWidth,
      behavior: calm ? "auto" : "smooth",
    });
  };
  return (
    <section className="dashboard-discover club-carousel" aria-label="Réseau">
      <div className="section-heading">
        <div>
          <h2>Les clubs à explorer</h2>
        </div>
        <div className="club-carousel-actions">
          <button
            className="club-carousel-arrow"
            aria-label="Clubs précédents"
            disabled={edges.start}
            onClick={() => move(-1)}
          >
            <ChevronLeft size={18} />
          </button>
          <button
            className="club-carousel-arrow"
            aria-label="Clubs suivants"
            disabled={edges.end}
            onClick={() => move(1)}
          >
            <ChevronRight size={18} />
          </button>
          <button className="text-button" onClick={onAll}>
            Tout voir
            <ArrowRight size={16} />
          </button>
        </div>
      </div>
      <div className="club-carousel-track" ref={track} onScroll={syncEdges}>
        {items.map((club) => (
          <ClubCard
            key={club.id}
            club={club}
            owned={ownedByClub(club.id)}
            profile={profile}
            onOpen={onOpen}
          />
        ))}
      </div>
    </section>
  );
}
