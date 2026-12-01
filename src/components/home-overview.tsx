import {
  ArrowRight,
  Globe2,
  Layers,
  MapPinned,
  Shield,
  Target,
  UserRound,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import { clubs, contacts, opportunities } from "@/lib/catalogue";
import { clubCountry, regionCount } from "@/lib/network";

const count = (n: number) => new Intl.NumberFormat("fr-FR").format(n);
type Figure = { id: string; value: number; label: string; icon: LucideIcon };
/**
 * What the Réseau really holds right now: no invented figures. Read at each render, because the lists
 * are filled in place once what the team published has loaded, after this module was read.
 */
function figuresNow(): Figure[] {
  const countries = new Set([
    ...clubs.map(clubCountry),
    ...opportunities.map((o) => o.country ?? "France"),
  ]).size;
  return [
    { id: "contacts", value: contacts.length, label: "Contacts", icon: UsersRound },
    { id: "clubs", value: clubs.length, label: "Clubs", icon: Shield },
    { id: "regions", value: regionCount(clubs), label: "Régions", icon: MapPinned },
    { id: "pays", value: countries, label: "Pays", icon: Globe2 },
  ];
}

export type HomeTarget = "network" | "agents" | "opportunities" | "journey" | "profile";
const shortcuts: { to: HomeTarget; label: string; icon: LucideIcon }[] = [
  { to: "network", label: "Rechercher un club", icon: Shield },
  { to: "agents", label: "Contacter un agent", icon: UserRound },
  { to: "opportunities", label: "Voir les opportunités", icon: Target },
  { to: "journey", label: "Suivre mes démarches", icon: Layers },
];

/** The top of the home page: the network at a glance, then where to go. */
export function HomeOverview({
  progress,
  locked,
  onGo,
}: {
  /** Opportunities stay closed until the profile is complete. */
  locked: boolean;
  /** Share of the profile filled in, in percent. */
  progress: number;
  onGo: (to: HomeTarget) => void;
}) {
  const figures = figuresNow();
  return (
    <>
      <section className="home-hero" aria-labelledby="hero-title">
        <div className="home-hero-copy">
          <h2 id="hero-title">
            Ton prochain club ne viendra pas <span>te chercher.</span>
          </h2>
          <p>Active ton réseau, contacte les bons profils et crée tes opportunités.</p>
          <button className="button primary" onClick={() => onGo("network")}>
            Explorer le réseau <ArrowRight size={17} aria-hidden="true" />
          </button>
        </div>
        <div className="home-globe">
          <img src="/images/globe.webp" width={900} height={900} alt="" />
          <svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">
            <path d="M16 20C18 34 30 30 40 34" />
            <path d="M82 16C80 28 70 26 64 32" />
            <path d="M90 62C86 72 78 60 72 56" />
            <path d="M22 72C28 62 30 70 40 60" />
            <circle cx="40" cy="34" r="1.3" />
            <circle cx="64" cy="32" r="1.3" />
            <circle cx="72" cy="56" r="1.3" />
            <circle cx="40" cy="60" r="1.3" />
          </svg>
          <ul aria-label="Le Réseau en chiffres">
            {figures.map(({ id, value, label, icon: Icon }) => (
              <li key={id} className={`home-chip is-${id}`}>
                <Icon size={20} aria-hidden="true" />
                <span>
                  <strong>{count(value)}</strong>
                  {label}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <nav className="home-shortcuts" aria-label="Accès rapides">
        {shortcuts.map(({ to, label, icon: Icon }) => (
          <button key={to} onClick={() => onGo(to)}>
            <Icon size={26} aria-hidden="true" />
            <span>
              {label}
              <ArrowRight size={16} aria-hidden="true" />
            </span>
          </button>
        ))}
      </nav>

      <div className="home-stats">
        {progress >= 100 ? (
          <button className="home-progress is-open" onClick={() => onGo("opportunities")}>
            <span className="home-progress-icon" aria-hidden="true">
              <Target size={22} />
            </span>
            <span>
              <strong>Les opportunités sont là</strong>
              Ton profil est complet
            </span>
            <ArrowRight size={18} aria-hidden="true" />
          </button>
        ) : (
          <button className="home-progress" onClick={() => onGo("profile")}>
            <span className="home-progress-icon" aria-hidden="true">
              <UserRound size={22} />
            </span>
            <span>
              <strong>{progress} %</strong>
              {locked ? "Complète ton profil pour ouvrir les opportunités" : "Profil complété"}
            </span>
            <span className="home-progress-bar" aria-hidden="true">
              <i style={{ width: `${progress}%` }} />
            </span>
          </button>
        )}
        <dl>
          {[figures[1], figures[0], figures[2], figures[3]].map(({ id, value, label, icon: Icon }) => (
            <div key={id}>
              <Icon size={24} aria-hidden="true" />
              <dd>{count(value)}</dd>
              <dt>{label}</dt>
            </div>
          ))}
        </dl>
      </div>
    </>
  );
}
