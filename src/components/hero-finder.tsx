"use client";

import { ArrowRight } from "lucide-react";
import { useState } from "react";
import type { ClubTier } from "@/lib/club-tiers";

export type HeroTier = { id: ClubTier; label: string; clubs: number };
export type HeroEmblem = { file: string; name: string; w: number; h: number };

/**
 * First step of the path, on the first screen: the player says which level they aim for
 * and goes to the clubs of that level. The emblems beside it follow the level picked.
 */
export function HeroFinder({
  total,
  tiers,
  emblems,
}: {
  total: number;
  tiers: HeroTier[];
  /** The emblems to show for each level; an empty list when the Réseau holds nothing there yet. */
  emblems: Record<ClubTier, HeroEmblem[]>;
}) {
  const [picked, setPicked] = useState<ClubTier | "">("");
  const current = tiers.find((t) => t.id === picked);
  const href = picked ? `/decouvrir/?niveau=${picked}` : "/decouvrir/";
  const count = current ? current.clubs : total;
  // Nothing picked: the national championships and cups, which every player knows.
  const shown = emblems[picked || "national"];
  const caption = { "": "Championnats et coupes", regional: "Ligues régionales", national: "Championnats et coupes", etranger: "Championnats étrangers" }[picked];
  return (
    <>
      <div className="sp-find">
        <fieldset>
          <legend>Quel niveau vises-tu ?</legend>
          <div className="sp-find-chips">
            {tiers.map((t) => (
              <button key={t.id} type="button" aria-pressed={picked === t.id} onClick={() => setPicked(picked === t.id ? "" : t.id)}>
                {t.label}
              </button>
            ))}
          </div>
        </fieldset>
        <a className="sp-cta" href={href}>
          {count > 0
            ? `Voir ${count > 1 ? `les ${count} clubs` : "le club"}${current ? ` · ${current.label}` : ""}`
            : "Voir tous les clubs"}
          <ArrowRight size={20} aria-hidden="true" />
        </a>
        <p className="sp-find-note" aria-live="polite">
          {current && current.clubs === 0
            ? current.id === "etranger"
              ? "Les clubs étrangers arrivent dans le Réseau, en Europe et en Afrique francophone. En attendant, tous les clubs sont ouverts."
              : `Le Réseau n’a pas encore de club de niveau ${current.label.toLowerCase()} : en attendant, tous les clubs sont ouverts.`
            : "Chercher un club et voir qui décide du recrutement, c’est gratuit. L’abonnement t’ouvre ensuite l’espace membre et les contacts."}
        </p>
      </div>

      <div className="sp-leagues">
        <p>{caption}</p>
        {shown.length > 0 ? (
          // Remounted on each choice so the emblems come in again.
          <ul key={picked} aria-label="Les championnats, coupes et ligues que visent les joueurs">
            {shown.map((emblem, i) => (
              <li key={emblem.file} style={{ "--i": i } as React.CSSProperties}>
                <img
                  src={`/images/championnats/${emblem.file}.webp`}
                  width={emblem.w}
                  height={emblem.h}
                  alt={emblem.name}
                  decoding="async"
                />
              </li>
            ))}
          </ul>
        ) : (
          <div className="sp-leagues-none" key={picked}>
            <strong>Aucun club à l’étranger pour l’instant.</strong>
            <span>Le Réseau couvre la France : {total} clubs, du régional au national.</span>
          </div>
        )}
      </div>
    </>
  );
}
