"use client";
import { useRef, useState } from "react";
import {
  Apple,
  ArrowRight,
  ArrowUpRight,
  Brain,
  Check,
  ClipboardList,
  Clock3,
  Dumbbell,
  Flame,
  Footprints,
  GlassWater,
  LockKeyhole,
  Search,
  SearchX,
  Send,
  Shirt,
  Target,
  Wind,
  type LucideIcon,
} from "lucide-react";
import { guideCategories, guides, type GuideCategory } from "@/lib/demo";

type Side = "left" | "right" | "top" | "bottom" | "top-start" | "top-end" | "bottom-end";
type Spot = {
  /** Object of the locker room, as the label names it. */
  name: string;
  text: string;
  icon: LucideIcon;
  guide: string;
  /**
   * Position on /images/vestiaire.webp, in percent: the same on every screen.
   * Each point sits far enough from its object to leave it visible on a phone,
   * where the picture is shown at half the size.
   */
  x: number;
  y: number;
  /** Side the label opens on: from the tablet up, then on a phone. */
  wide: Side;
  phone: Side;
};

const spots: Spot[] = [
  { name: "Maillot", text: "Bien choisir sa tenue pour performer", icon: Shirt, guide: "kit", x: 53.9, y: 41, wide: "bottom", phone: "bottom" },
  { name: "Mental", text: "Garder le bon état d’esprit", icon: Brain, guide: "mindset", x: 71.5, y: 33, wide: "top-end", phone: "top" },
  { name: "Nutrition", text: "Bien manger et boire avant un match", icon: GlassWater, guide: "fuel", x: 30, y: 55, wide: "bottom-end", phone: "top-start" },
  { name: "Short", text: "Jouer libéré le jour d’un essai", icon: Wind, guide: "freedom", x: 46.8, y: 61.5, wide: "bottom", phone: "bottom" },
  { name: "Chaussures", text: "Choisir les bons crampons", icon: Footprints, guide: "boots", x: 71.5, y: 63, wide: "bottom", phone: "bottom" },
];
const FEATURED = "trial";
const categoryIcons: Record<GuideCategory, LucideIcon> = {
  mental: Brain,
  physique: Dumbbell,
  technique: Target,
  nutrition: Apple,
  tactique: ClipboardList,
  demarches: Send,
};
// The five themes shown as cards; « Démarches » is reached with « Voir toutes les catégories ».
const shownCategories = guideCategories.filter((c) => c.id !== "demarches");
const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

/** The Vestiaire as a place: a locker room whose objects open the guides. */
export function LockerRoom({
  read,
  locked,
  onOpen,
}: {
  read: string[];
  /** Guides need Medium or Premium, and the player has neither. */
  locked: boolean;
  onOpen: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<GuideCategory | null>(null);
  const list = useRef<HTMLElement>(null);
  // The team can hide any guide: the featured one falls back on the first.
  const featured = guides.find((g) => g.id === FEATURED) ?? guides[0];
  const words = plain(query).trim().split(/\s+/).filter(Boolean);
  const shown = guides.filter((g) => {
    const label = guideCategories.find((c) => c.id === g.category)!.label;
    const text = plain(`${g.title} ${g.intro} ${g.tag} ${label}`);
    return (!category || g.category === category) && words.every((w) => text.includes(w));
  });
  const toList = () => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    list.current?.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
  };
  const chosen = guideCategories.find((c) => c.id === category);
  return (
    <div className="vest">
      <section className="vest-hero" aria-labelledby="locker-title">
        <div className="vest-copy">
          <span className="vest-eyebrow">
            <Shirt size={14} aria-hidden="true" />
            Le vestiaire
          </span>
          <h1 id="locker-title">
            Le <span className="title-accent">vestiaire.</span>
          </h1>
          <p>Conseils, astuces et contenus pour progresser sur et en dehors du terrain.</p>
          <form
            className="vest-search"
            role="search"
            onSubmit={(event) => {
              event.preventDefault();
              toList();
            }}
          >
            <Search size={19} aria-hidden="true" />
            <input
              type="search"
              aria-label="Rechercher un conseil"
              placeholder="Rechercher un conseil…"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </form>
        </div>
        <div className="vest-scene">
          <div className="vest-canvas">
            <img src="/images/vestiaire.webp" width={1920} height={1080} alt="" />
            <ul className="vest-spots">
              {spots.map((spot) => {
                const guide = guides.find((g) => g.id === spot.guide);
                if (!guide) return null;
                const done = read.includes(guide.id);
                const Icon = spot.icon;
                return (
                  <li
                    key={spot.name}
                    className={`vest-spot w-${spot.wide} p-${spot.phone}`}
                    style={{ left: `${spot.x}%`, top: `${spot.y}%` }}
                  >
                    <button
                      onClick={() => onOpen(guide.id)}
                      aria-label={`${spot.name} : ${guide.title}${done ? " Guide terminé." : ""}`}
                    >
                      <span className={`vest-dot${done ? " is-done" : ""}`} aria-hidden="true">
                        {done ? <Check size={18} strokeWidth={3} /> : <Icon size={18} />}
                      </span>
                      <span className="vest-label" aria-hidden="true">
                        <strong>
                          {spot.name}
                          <ArrowRight size={14} />
                        </strong>
                        <small>{spot.text}</small>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
        {featured && (
        <button className="vest-feature" onClick={() => onOpen(featured.id)}>
          <span className="vest-feature-art">
            <img src="/images/vestiaire/conseil.webp" width={720} height={405} alt="" loading="lazy" />
            <span className="vest-feature-tag">
              <Flame size={13} aria-hidden="true" />
              Conseil du moment
            </span>
          </span>
          <span className="vest-feature-body">
            <strong>{featured.title}</strong>
            <span className="vest-feature-text">{featured.intro}</span>
            <span className="vest-feature-foot">
              <span>
                {locked ? (
                  <>
                    <LockKeyhole size={14} aria-hidden="true" />
                    Titulaire et International
                  </>
                ) : (
                  <>
                    <Clock3 size={14} aria-hidden="true" />
                    {featured.duration} de lecture
                  </>
                )}
              </span>
              <i aria-hidden="true">
                <ArrowRight size={18} />
              </i>
            </span>
          </span>
        </button>
        )}
      </section>

      <section className="vest-cats" aria-labelledby="vest-cats-title">
        <header>
          <h2 id="vest-cats-title">Nos catégories</h2>
          <button
            onClick={() => {
              setCategory(null);
              setQuery("");
              toList();
            }}
          >
            Voir toutes les catégories
            <ArrowRight size={16} aria-hidden="true" />
          </button>
        </header>
        <ul>
          {shownCategories.map((c) => {
            const Icon = categoryIcons[c.id];
            const count = guides.filter((g) => g.category === c.id).length;
            return (
              <li key={c.id}>
                <button
                  className="vest-cat"
                  aria-pressed={category === c.id}
                  disabled={count === 0}
                  onClick={() => {
                    setCategory(category === c.id ? null : c.id);
                    setQuery("");
                    toList();
                  }}
                >
                  <img src={`/images/vestiaire/${c.id}.webp`} width={720} height={405} alt="" loading="lazy" />
                  <Icon size={26} aria-hidden="true" />
                  <strong>{c.label}</strong>
                  <small>{count === 0 ? "Bientôt" : c.tagline}</small>
                  <i aria-hidden="true">
                    <ArrowRight size={17} />
                  </i>
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="vest-list" ref={list} aria-labelledby="vest-list-title">
        <header>
          <h2 id="vest-list-title" className="locker-list-title">
            {chosen ? `Guides ${chosen.label}` : words.length ? "Résultats" : "Tous les guides"}
          </h2>
          <span role="status">
            {shown.length} guide{shown.length > 1 ? "s" : ""}
          </span>
          {(chosen || words.length > 0) && (
            <button
              onClick={() => {
                setCategory(null);
                setQuery("");
              }}
            >
              Tout afficher
            </button>
          )}
        </header>
        {shown.length === 0 ? (
          <div className="network-empty">
            <SearchX size={24} aria-hidden="true" />
            <h3>Aucun guide pour cette recherche.</h3>
            <p>Essaie un autre mot ou affiche tous les guides.</p>
          </div>
        ) : (
          <div className="guides-grid">
            {shown.map((g) => (
              <button className={`guide-card ${g.color}`} key={g.id} onClick={() => onOpen(g.id)}>
                <div className="guide-card-art">
                  <span>{String(guides.indexOf(g) + 1).padStart(2, "0")}</span>
                  <ArrowUpRight size={34} />
                </div>
                <span className="eyebrow">{g.tag}</span>
                <h3>{g.title}</h3>
                <p>{g.intro}</p>
                {locked && (
                  <span className="guide-locked">
                    <LockKeyhole size={13} />
                    Titulaire et International
                  </span>
                )}
                {read.includes(g.id) && (
                  <span className="guide-read">
                    <Check size={13} />
                    Guide terminé
                  </span>
                )}
                <div>
                  <span>
                    <Clock3 size={13} />
                    {g.duration} de lecture
                  </span>
                  <ArrowUpRight size={20} />
                </div>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
