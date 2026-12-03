"use client";

import { ArrowRight } from "lucide-react";
import { useState } from "react";
import type { ClubTier } from "@/lib/club-tiers";

export type HeroTier = { id: ClubTier; label: string; clubs: number };

/**
 * First step of the path, on the first screen: the player says which level they aim for
 * and goes to the clubs of that level.
 */
export function HeroFinder({
  total,
  reach,
  tiers,
}: {
  total: number;
  /** The size of the Réseau as the page states it: "+3 000 clubs dans 20 pays". */
  reach: string;
  tiers: HeroTier[];
}) {
  const [picked, setPicked] = useState<ClubTier | "">("");
  const current = tiers.find((t) => t.id === picked);
  const href = picked ? `/decouvrir/?niveau=${picked}` : "/decouvrir/";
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
          Choisis le club où tu veux signer
          <ArrowRight size={20} aria-hidden="true" />
        </a>
        <p className="sp-find-note" aria-live="polite">
          {current && current.clubs === 0
            ? current.id === "etranger"
              ? "Les clubs étrangers arrivent dans le Réseau, en Europe et en Afrique francophone. En attendant, tous les clubs sont ouverts."
              : `Le Réseau n’a pas encore de club de niveau ${current.label.toLowerCase()} : en attendant, tous les clubs sont ouverts.`
            : `Gratuit pour chercher · ${reach}`}
        </p>
      </div>
    </>
  );
}
