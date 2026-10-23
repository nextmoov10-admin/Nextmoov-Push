"use client";

import { useEffect, useState } from "react";
import { IconBadge, Credit, Badge, Modal, SectionHeading, Empty } from "./ui";
import { ProcessSteps } from "./process-steps";
import { CareerHub } from "./career-hub";
import { ActionMissions } from "./action-missions";
import { OpportunityDeadline } from "./opportunity-deadline";
import { opportunityTiming } from "@/lib/opportunity-time";
import {
  careerXp,
  careerLevel,
  maxCareerXp,
  missionDefinitions,
  missionReady,
  type MissionId,
} from "@/lib/career";
import { ProfileCard } from "./player-card";
import { OpportunityCard } from "./opportunity-card";
import { ProfileWizard } from "./profile-wizard";
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Bell,
  Bookmark,
  CalendarDays,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Clock3,
  Coins,
  Download,
  ExternalLink,
  FileText,
  Flag,
  Footprints,
  Globe2,
  GraduationCap,
  House,
  Layers3,
  LockKeyhole,
  MapPin,
  Menu,
  MessageCircle,
  Plus,
  Search,
  Settings2,
  ShieldCheck,
  Target,
  Trophy,
  UserRound,
  UsersRound,
  Video,
  Wallet,
  X,
} from "lucide-react";
import {
  completion,
  contacts,
  defaultProfile,
  guides,
  initialState,
  opportunities,
  parseSaved,
  positions,
  reducer,
  regions,
  type Contact,
  type DemoState,
  type Opportunity,
  type Profile,
  type View,
} from "@/lib/demo";

type ModalState =
  | { type: "opportunity"; id: string }
  | { type: "contact"; id: string }
  | { type: "guide"; id: string }
  | {
      type:
        | "wallet"
        | "onboarding"
        | "notifications"
        | "search"
        | "more"
        | "plans"
        | "help"
        | "reset";
    }
  | null;
const navItems = [
  {
    id: "dashboard",
    label: "Carrière",
    description: "Profil et progression",
    icon: House,
  },
  {
    id: "opportunities",
    label: "Opportunités",
    description: "Essais, stages et recrutement",
    icon: Target,
  },
  {
    id: "network",
    label: "Réseau",
    description: "Contacts de clubs",
    icon: Globe2,
  },
  {
    id: "journey",
    label: "Démarches",
    description: "Candidatures et contacts",
    icon: Footprints,
  },
  {
    id: "guides",
    label: "Vestiaire",
    description: "Conseils et préparation",
    icon: GraduationCap,
  },
] as const;
const titles: Record<View, string> = {
  dashboard: "Ma carrière",
  opportunities: "Opportunités",
  network: "Le réseau",
  profile: "Mon profil",
  journey: "Mes démarches",
  guides: "Le vestiaire",
  favorites: "Mes favoris",
};
const storageKey = "nextmove.prototype.v1";

export default function NextMove() {
  const [state, setState] = useState<DemoState>(initialState);
  const [ready, setReady] = useState(false);
  const [view, setView] = useState<View>("dashboard");
  const [modal, setModal] = useState<ModalState>(null);
  const [toast, setToast] = useState("");
  const [filter, setFilter] = useState("Toutes");
  const [region, setRegion] = useState("Toutes les régions");
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [profileTab, setProfileTab] = useState("Vue d’ensemble");
  const [pdfLoading, setPdfLoading] = useState(false);
  const [celebration, setCelebration] = useState("");
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const sync = () => setNow(Date.now());
    sync();
    const timer = window.setInterval(sync, 30_000);
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("focus", sync);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("focus", sync);
    };
  }, []);
  useEffect(() => {
    if (!celebration) return;
    const timer = setTimeout(() => setCelebration(""), 3800);
    return () => clearTimeout(timer);
  }, [celebration]);
  const notify = (text: string) => setToast(text);
  useEffect(() => {
    try {
      const saved = parseSaved(localStorage.getItem(storageKey));
      if (saved) setState(saved);
    } catch {}
    setReady(true);
    const hash = location.hash.slice(1);
    if (hash in titles) setView(hash as View);
    const sync = () => {
      const next = location.hash.slice(1);
      if (next in titles) setView(next as View);
    };
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  useEffect(() => {
    if (ready)
      try {
        localStorage.setItem(storageKey, JSON.stringify(state));
      } catch {}
  }, [state, ready]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 4500);
    return () => clearTimeout(timer);
  }, [toast]);
  useEffect(() => {
    const listener = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setModal({ type: "search" });
      }
    };
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);
  const dispatch = (action: Parameters<typeof reducer>[1]) =>
    setState((s) => reducer(s, action));
  const go = (next: View) => {
    setView(next);
    setModal(null);
    setQuery("");
    setFilter("Toutes");
    setRegion("Toutes les régions");
    window.location.hash = next;
    window.scrollTo({ top: 0, behavior: "instant" });
  };
  const openOpp = (id: string) => setModal({ type: "opportunity", id });
  const progress = completion(state.profile);
  const p = state.profile;
  const exportPdf = async () => {
    setPdfLoading(true);
    try {
      const { downloadCv } = await import("@/lib/cv");
      await downloadCv(p);
      dispatch({ type: "cv-exported" });
      notify("Ton CV PDF est prêt.");
    } catch {
      notify("Le PDF n’a pas pu être généré. Réessaie dans un instant.");
    } finally {
      setPdfLoading(false);
    }
  };
  const apply = (id: string) => {
    const opp = opportunities.find((o) => o.id === id);
    if (!opp) return;
    if (opportunityTiming(opp.closesAt, Date.now()).closed) {
      setNow(Date.now());
      notify("Les candidatures pour cette opportunité sont closes.");
      return;
    }
    if (state.applications.includes(id)) {
      notify("Ta candidature de démonstration est déjà enregistrée.");
      return;
    }
    if (state.credits < opp.cost) {
      notify("Moves de démonstration insuffisants. Recharge ton portefeuille.");
      return;
    }
    dispatch({ type: "apply", id });
    notify(
      "Candidature de démonstration enregistrée. Aucun dossier n’a été envoyé à un club.",
    );
  };
  const unlock = (id: string) => {
    const c = contacts.find((c) => c.id === id);
    if (!c) return;
    if (state.credits < c.cost) {
      notify("Moves de démonstration insuffisants.");
      return;
    }
    dispatch({ type: "unlock", id });
    notify("Contact fictif débloqué et ajouté à tes démarches.");
  };
  const xp = careerXp(state.career);
  const level = careerLevel(xp);
  const claimMission = (id: MissionId) => {
    if (state.career.claimed.includes(id) || !missionReady(state, id)) return;
    const mission = missionDefinitions.find((m) => m.id === id)!;
    dispatch({ type: "claim-mission", id });
    const next = xp + mission.xp;
    setCelebration(
      next >= 200 && xp < 200
        ? `+${mission.xp} XP · Style Glace débloqué !`
        : careerLevel(next).number > careerLevel(xp).number
          ? `+${mission.xp} XP · Niveau ${careerLevel(next).number} atteint !`
          : `Objectif validé · +${mission.xp} XP`,
    );
  };
  const startMission = (id: MissionId) => {
    if (id === "intro") setModal({ type: "onboarding" });
    else if (id === "favorite") go("opportunities");
    else if (id === "cv") void exportPdf();
    else if (id === "application") go("opportunities");
    else if (id === "outreach")
      go(state.unlocked.length ? "journey" : "network");
    else setModal({ type: "guide", id: "message" });
  };
  const visibleOpps = opportunities.filter(
    (o) =>
      (filter === "Toutes" || o.type === filter) &&
      (region === "Toutes les régions" || o.region === region) &&
      `${o.title} ${o.club} ${o.position} ${o.city}`
        .toLowerCase()
        .includes(query.toLowerCase()) &&
      (view !== "favorites" || state.favorites.includes(o.id)),
  );
  const renderOpp = (o: Opportunity) => (
    <OpportunityCard
      key={o.id}
      opp={o}
      now={now}
      saved={state.favorites.includes(o.id)}
      applied={state.applications.includes(o.id)}
      onSave={() => dispatch({ type: "favorite", id: o.id })}
      onOpen={() => openOpp(o.id)}
    />
  );

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">
        Aller au contenu
      </a>
      <aside className="sidebar">
        <button
          className="brand"
          onClick={() => go("dashboard")}
          aria-label="NEXT MOVE, accueil"
        >
          <img
            src="/images/brand-wordmark.png"
            alt=""
            width={1774}
            height={887}
          />
        </button>
        <div className="sidebar-season">
          <span className="status-dot" /> SAISON 2026 — 2027
        </div>
        <span className="nav-label">EXPLORER</span>
        <nav aria-label="Navigation principale">
          {navItems.map(({ id, label, description, icon: Icon }) => (
            <button
              key={id}
              className={`nav-item ${view === id ? "active" : ""}`}
              onClick={() => go(id)}
              aria-label={label}
              title={label}
              aria-current={view === id ? "page" : undefined}
            >
              <Icon size={19} />
              <span className="nav-copy">
                <strong>{label}</strong>
                <small>{description}</small>
              </span>
              {id === "opportunities" && (
                <span className="nav-count">{opportunities.length}</span>
              )}
            </button>
          ))}
        </nav>
        <div className="nav-divider" />
        <span className="nav-label">MON ESPACE</span>
        <button
          aria-label="Mon profil joueur"
          title="Mon profil joueur"
          aria-current={view === "profile" ? "page" : undefined}
          className={`nav-item ${view === "profile" ? "active" : ""}`}
          onClick={() => go("profile")}
        >
          <UserRound size={19} />
          <span>Mon profil joueur</span>
        </button>
        <button
          aria-label="Mes favoris"
          title="Mes favoris"
          aria-current={view === "favorites" ? "page" : undefined}
          className={`nav-item ${view === "favorites" ? "active" : ""}`}
          onClick={() => go("favorites")}
        >
          <Bookmark size={19} />
          <span>Mes favoris</span>
          {state.favorites.length > 0 && (
            <span className="nav-count">{state.favorites.length}</span>
          )}
        </button>
        <div className="sidebar-bottom">
          <div className="member-card">
            <span className="member-label">NEXT MOVE / MEMBERSHIP</span>
            <h3>
              Une longueur
              <br />
              d’avance.
            </h3>
            <p>Les services pour aller plus loin dans ton projet.</p>
            <button onClick={() => setModal({ type: "plans" })}>
              Découvrir les avantages <ArrowUpRight size={15} />
            </button>
          </div>
          <button
            className="nav-item help-link"
            onClick={() => setModal({ type: "help" })}
          >
            <CircleHelp size={18} />
            Un coup de main ?<ArrowUpRight size={14} />
          </button>
          <div className="sidebar-footer">
            <span>MAKE YOUR MOVE.</span>
            <span>© NEXT MOVE 2026</span>
          </div>
        </div>
      </aside>

      <div className="main-shell">
        <header className="topbar">
          <div className="breadcrumb">
            <span>NEXT MOVE</span>
            <ChevronRight size={13} />
            <strong>{titles[view]}</strong>
          </div>
          <button
            className="mobile-brand"
            onClick={() => go("dashboard")}
            aria-label="NEXT MOVE, accueil"
          >
            <img
              src="/images/brand-wordmark.png"
              alt=""
              width={1774}
              height={887}
            />
          </button>
          <div className="topbar-actions">
            <button
              className="search-trigger"
              onClick={() => setModal({ type: "search" })}
            >
              <Search size={16} />
              <span>Rechercher</span>
              <kbd>⌘ K</kbd>
            </button>
            <button
              className="wallet-button"
              onClick={() => setModal({ type: "wallet" })}
              aria-label={`Portefeuille : ${state.credits} Moves de démonstration`}
            >
              <Coins size={16} />
              <strong>{state.credits}</strong>
              <span>Moves</span>
              <Plus size={14} />
            </button>
            <button
              className="icon-button notifications-trigger"
              aria-label="Notifications"
              onClick={() => setModal({ type: "notifications" })}
            >
              <Bell size={19} />
              {state.applications.length > 0 && <i />}
            </button>
            <button
              className="account-chip"
              aria-label="Ouvrir mon espace personnel"
              title={`Niveau NEXT MOVE ${level.number} · ${xp} XP d’activité`}
              aria-haspopup="dialog"
              onClick={() => setModal({ type: "more" })}
            >
              <span
                className="account-level"
                aria-label={`Niveau NEXT MOVE ${level.number}`}
              >
                <small>NIV.</small>
                <strong>{String(level.number).padStart(2, "0")}</strong>
              </span>
              <span className="avatar-button">
                {p.photo ? (
                  <img src={p.photo} alt="" />
                ) : (
                  `${p.firstName[0]}${p.lastName[0]}`
                )}
              </span>
            </button>
          </div>
        </header>

        <main
          id="main-content"
          className={`main-content ${view === "dashboard" ? "nm-dashboard" : ""}`}
        >
          {view === "dashboard" && (
            <>
              <div className="page-heading">
                <div>
                  <span className="eyebrow">MODE CARRIÈRE / SAISON 26—27</span>
                  <h1>
                    Bonjour, <span>{p.firstName}.</span>
                  </h1>
                  <p>
                    Prépare ton profil, trouve un club et suis tes démarches.
                  </p>
                </div>
                <button
                  className="button secondary compact"
                  onClick={() => setModal({ type: "onboarding" })}
                >
                  <UserRound size={16} />
                  {state.onboarded ? "Modifier mon profil" : "Créer mon profil"}
                </button>
              </div>
              <div className="dashboard-grid">
                <div className="dashboard-main">
                  <div className="mobile-career-card">
                    <ProfileCard
                      onPhoto={() => setModal({ type: "onboarding" })}
                      profile={p}
                      onEdit={() => go("profile")}
                      style={state.career.cardStyle}
                      xp={xp}
                      onStyle={(style) =>
                        dispatch({ type: "card-style", style })
                      }
                    />
                  </div>
                  <div
                    className="career-shortcuts"
                    aria-label="Accès aux opportunités et aux contacts"
                  >
                    <button onClick={() => go("opportunities")}>
                      <span className="shortcut-index" aria-hidden="true">
                        01
                      </span>
                      <span>
                        <strong>Répondre à une opportunité</strong>
                        <small>
                          Un essai, un stage ou un besoin de recrutement.
                        </small>
                      </span>
                      <ArrowUpRight size={19} />
                    </button>
                    <button onClick={() => go("network")}>
                      <span className="shortcut-index" aria-hidden="true">
                        02
                      </span>
                      <span>
                        <strong>Contacter un club</strong>
                        <small>Des coordonnées pour démarcher toi-même.</small>
                      </span>
                      <ArrowUpRight size={19} />
                    </button>
                  </div>
                  <section className="hero" aria-label="Make your move">
                    <div className="hero-content">
                      <span className="hero-eyebrow">
                        TA SAISON COMMENCE ICI.
                      </span>
                      <h2 aria-label="Make your move.">
                        <span>MAKE</span>
                        <span>YOUR</span>
                        <span className="hero-move">
                          MOVE<span className="hero-stop">.</span>
                        </span>
                      </h2>
                      <p>
                        Le terrain t’attend.
                        <br />À toi de provoquer la rencontre.
                      </p>
                      <button
                        className="button primary"
                        onClick={() => go("opportunities")}
                      >
                        Explorer les opportunités <ArrowUpRight size={19} />
                      </button>
                    </div>
                    <div className="hero-visual" aria-hidden="true">
                      <img
                        className="hero-image"
                        src="/images/football-dusk.webp"
                        alt=""
                        fetchPriority="high"
                      />
                      <svg
                        className="move-trajectory"
                        viewBox="0 0 300 400"
                        fill="none"
                      >
                        <path
                          className="trajectory-line"
                          pathLength="1"
                          d="M-20 330H55Q75 330 86 312L205 112Q216 94 236 94H270"
                          stroke="currentColor"
                          strokeWidth="9"
                          strokeLinecap="round"
                        />
                        <circle cx="55" cy="330" r="12" fill="currentColor" />
                        <circle cx="270" cy="94" r="12" fill="currentColor" />
                      </svg>
                      <span className="hero-photo-caption">
                        UN JOUEUR. UNE CONNEXION.
                        <br />
                        UNE OPPORTUNITÉ.
                      </span>
                      <span className="hero-visual-index">
                        LE PROCHAIN MOUVEMENT
                        <br />
                        <strong>C’EST LE TIEN.</strong>
                      </span>
                    </div>
                  </section>
                  <div className="stat-strip">
                    <button onClick={() => go("profile")}>
                      <span className="stat-icon">
                        <UserRound size={19} />
                      </span>
                      <div>
                        <strong>
                          {progress}
                          <small>%</small>
                        </strong>
                        <span>Profil complété</span>
                      </div>
                      <div className="mini-progress">
                        <i style={{ width: `${progress}%` }} />
                      </div>
                    </button>
                    <button onClick={() => go("journey")}>
                      <span className="stat-icon">
                        <Flag size={19} />
                      </span>
                      <div>
                        <strong>
                          {String(state.applications.length).padStart(2, "0")}
                        </strong>
                        <span>Candidatures</span>
                      </div>
                      <ArrowUpRight size={16} />
                    </button>
                    <button onClick={() => go("network")}>
                      <span className="stat-icon">
                        <UsersRound size={19} />
                      </span>
                      <div>
                        <strong>
                          {String(state.unlocked.length).padStart(2, "0")}
                        </strong>
                        <span>Contacts débloqués</span>
                      </div>
                      <ArrowUpRight size={16} />
                    </button>
                  </div>
                  <CareerHub
                    state={state}
                    onMission={startMission}
                    onClaim={claimMission}
                    celebration={celebration}
                  />
                  <SectionHeading
                    eyebrow="OPPORTUNITÉS"
                    title="Les opportunités du moment"
                    action="Tout voir"
                    onAction={() => go("opportunities")}
                  />
                  <div className="opportunity-grid dashboard-opportunities">
                    {opportunities.slice(0, 3).map(renderOpp)}
                  </div>
                  <ActionMissions
                    state={state}
                    onMission={startMission}
                    onClaim={claimMission}
                  />
                  <div className="bottom-discovery">
                    <div className="connection-mark" aria-hidden="true">
                      <span />
                      <i />
                      <span />
                    </div>
                    <div>
                      <span className="eyebrow">02 / CRÉER LE CONTACT</span>
                      <h3>Le bon interlocuteur.</h3>
                      <p>
                        Coachs, recruteurs, responsables sportifs. Explore le
                        réseau.
                      </p>
                    </div>
                    <button
                      className="round-arrow"
                      onClick={() => go("network")}
                      aria-label="Explorer le réseau"
                    >
                      <ArrowUpRight size={23} />
                    </button>
                  </div>
                </div>
                <aside className="dashboard-aside">
                  <div className="aside-heading">
                    <span>TON PROFIL</span>
                    <button
                      aria-label="Modifier ma carte joueur"
                      onClick={() => setModal({ type: "onboarding" })}
                    >
                      <Settings2 size={15} />
                    </button>
                  </div>
                  <ProfileCard
                    onPhoto={() => setModal({ type: "onboarding" })}
                    profile={p}
                    onEdit={() => go("profile")}
                    style={state.career.cardStyle}
                    xp={xp}
                    onStyle={(style) => dispatch({ type: "card-style", style })}
                  />
                  <section className="next-step panel">
                    <div className="panel-kicker">
                      <span className="tiny-icon">
                        <Footprints size={15} />
                      </span>
                      TON DOSSIER
                    </div>
                    <h3>
                      {progress === 100
                        ? "Ton dossier est prêt."
                        : "Prêt à candidater ?"}
                    </h3>
                    <p>
                      {progress === 100
                        ? "Garde ton parcours et tes statistiques à jour avant ta prochaine candidature."
                        : !p.bio && !p.video
                          ? "Ajoute ta présentation et une vidéo pour compléter ton dossier."
                          : !p.bio
                            ? "Présente ton parcours et tes qualités en quelques mots."
                            : !p.video
                              ? "Ajoute une vidéo pour montrer tes qualités sur le terrain."
                              : "Complète les informations manquantes dans ton profil."}
                    </p>
                    <div className="progress-label">
                      <span>Profil complété</span>
                      <strong>{progress}%</strong>
                    </div>
                    <div className="progress-bar">
                      <span style={{ width: `${progress}%` }} />
                    </div>
                    <button
                      className="text-button"
                      onClick={() => setModal({ type: "onboarding" })}
                    >
                      Compléter mon profil <ArrowRight size={15} />
                    </button>
                  </section>
                  <button
                    className="guide-teaser"
                    onClick={() => setModal({ type: "guide", id: "message" })}
                  >
                    <span className="guide-teaser-top">
                      <GraduationCap size={18} />
                      <span>LE VESTIAIRE / GUIDE 01</span>
                    </span>
                    <h3>
                      Comment écrire
                      <br />à un coach ?
                    </h3>
                    <span className="guide-teaser-bottom">
                      4 min de lecture <ArrowUpRight size={18} />
                    </span>
                  </button>
                </aside>
              </div>
            </>
          )}

          {(view === "opportunities" || view === "favorites") && (
            <>
              <div className="page-heading">
                <div>
                  <span className="eyebrow">EXPLORER / OPPORTUNITÉS</span>
                  <h1>
                    {view === "favorites"
                      ? "Mes favoris."
                      : "Les opportunités."}
                  </h1>
                  <p>
                    {view === "favorites"
                      ? "Les opportunités que tu veux garder à portée de main."
                      : "Candidate à des essais, des stages et des besoins de recrutement avec ton profil joueur."}
                  </p>
                </div>
                <button
                  className="button secondary"
                  onClick={() =>
                    go(view === "favorites" ? "opportunities" : "favorites")
                  }
                >
                  <Bookmark size={17} />
                  {view === "favorites"
                    ? "Toutes les opportunités"
                    : `Mes favoris (${state.favorites.length})`}
                </button>
              </div>
              {view === "opportunities" && (
                <ProcessSteps
                  label="Comment candidater"
                  steps={[
                    {
                      title: "Choisis une opportunité",
                      description:
                        "Vérifie le poste, le niveau et les conditions.",
                    },
                    {
                      title: "Candidate avec ton profil",
                      description:
                        "Le coût en Moves est indiqué avant confirmation.",
                    },
                    {
                      title: "Retrouve ton dossier",
                      description: "Suis ta candidature dans Démarches.",
                    },
                  ]}
                />
              )}
              <div className="filter-toolbar">
                <div
                  className="filter-tabs"
                  role="group"
                  aria-label="Type d’opportunité"
                >
                  {["Toutes", "Essai en club", "Stage", "Mise en relation"].map(
                    (t) => (
                      <button
                        key={t}
                        className={filter === t ? "selected" : ""}
                        aria-pressed={filter === t}
                        onClick={() => setFilter(t)}
                      >
                        {t}
                      </button>
                    ),
                  )}
                </div>
                <label className="select-wrap">
                  <MapPin size={15} />
                  <select
                    aria-label="Région des opportunités"
                    value={region}
                    onChange={(e) => setRegion(e.target.value)}
                  >
                    <option>Toutes les régions</option>
                    {regions.map((r) => (
                      <option key={r}>{r}</option>
                    ))}
                  </select>
                  <ChevronDown size={14} />
                </label>
              </div>
              <div className="results-line">
                <span>
                  {visibleOpps.length} opportunité
                  {visibleOpps.length !== 1 ? "s" : ""}{" "}
                  {view === "favorites"
                    ? "enregistrée" + (visibleOpps.length !== 1 ? "s" : "")
                    : "à découvrir"}
                </span>
                <span>Données de démonstration</span>
              </div>
              {visibleOpps.length ? (
                <div className="opportunity-grid listing">
                  {visibleOpps.map(renderOpp)}
                </div>
              ) : (
                <Empty
                  icon={<Bookmark />}
                  title={
                    view === "favorites"
                      ? "Aucune opportunité enregistrée."
                      : "Aucune opportunité pour ces filtres."
                  }
                  text={
                    view === "favorites"
                      ? "Enregistre une opportunité avec le marque-page pour la retrouver plus tard."
                      : "Essaie une autre région ou un autre type d’opportunité."
                  }
                  action="Explorer les opportunités"
                  onAction={() => go("opportunities")}
                />
              )}
              <div className="info-banner">
                <CircleHelp size={20} />
                <p>
                  <strong>Comment ça marche ?</strong> Tu candidates avec ton
                  profil. L’organisateur examine les dossiers et sélectionne les
                  participants. Une candidature ne garantit pas une sélection.
                </p>
              </div>
            </>
          )}

          {view === "network" && (
            <>
              <div className="page-heading">
                <div>
                  <span className="eyebrow">EXPLORER / CONTACTS</span>
                  <h1>Le réseau.</h1>
                  <p>Trouve qui contacter, selon ta région et ton niveau.</p>
                </div>
                <button
                  className="button secondary"
                  onClick={() => go("journey")}
                >
                  <UsersRound size={17} />
                  Mes contacts ({state.unlocked.length})
                </button>
              </div>
              <ProcessSteps
                label="Comment utiliser le réseau"
                steps={[
                  {
                    title: "Trouve un interlocuteur",
                    description: "Filtre par région, catégorie ou fonction.",
                  },
                  {
                    title: "Débloque ses coordonnées",
                    description: "Un achat en Moves, un contact conservé.",
                  },
                  {
                    title: "Présente ton projet",
                    description: "Tu contactes toi-même la personne.",
                  },
                ]}
              />
              <p className="catalogue-note">
                <CircleHelp size={15} />
                Un contact du réseau n’a pas forcément de recrutement en cours.
                Pour un besoin identifié, consulte les{" "}
                <button onClick={() => go("opportunities")}>
                  opportunités <ArrowUpRight size={13} />
                </button>
                .
              </p>
              <div className="filter-toolbar">
                <label className="search-field">
                  <Search size={17} />
                  <input
                    aria-label="Rechercher un contact"
                    placeholder="Une fonction, une catégorie, un niveau…"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </label>
                <label className="select-wrap">
                  <MapPin size={15} />
                  <select
                    aria-label="Région des contacts"
                    value={region}
                    onChange={(e) => setRegion(e.target.value)}
                  >
                    <option>Toutes les régions</option>
                    {regions.map((r) => (
                      <option key={r}>{r}</option>
                    ))}
                  </select>
                  <ChevronDown size={14} />
                </label>
              </div>
              <div className="contact-grid">
                {contacts
                  .filter(
                    (c) =>
                      (region === "Toutes les régions" ||
                        c.region === region) &&
                      `${c.role} ${c.category} ${c.level}`
                        .toLowerCase()
                        .includes(query.toLowerCase()),
                  )
                  .map((c) => (
                    <article className="contact-card" key={c.id}>
                      <div className="contact-top">
                        <span className="contact-monogram" aria-hidden="true">
                          {c.initials}
                        </span>
                        <Badge>{c.category}</Badge>
                      </div>
                      <h3>{c.role}</h3>
                      <p>{c.level}</p>
                      <span className="contact-region">
                        <MapPin size={14} />
                        {c.region}
                      </span>
                      <div className="locked-preview">
                        <span>
                          {state.unlocked.includes(c.id)
                            ? "contact.demo@example.com"
                            : "••••••••@••••••.fr"}
                        </span>
                        {state.unlocked.includes(c.id) ? (
                          <Check size={14} />
                        ) : (
                          <LockKeyhole size={14} />
                        )}
                      </div>
                      <div className="contact-bottom">
                        <Credit amount={c.cost} />
                        <button
                          className="card-cta"
                          onClick={() =>
                            setModal({ type: "contact", id: c.id })
                          }
                        >
                          {state.unlocked.includes(c.id)
                            ? "Voir le contact"
                            : "Débloquer"}
                          <ArrowUpRight size={16} />
                        </button>
                      </div>
                    </article>
                  ))}
              </div>
              {!contacts.some(
                (c) =>
                  (region === "Toutes les régions" || c.region === region) &&
                  `${c.role} ${c.category} ${c.level}`
                    .toLowerCase()
                    .includes(query.toLowerCase()),
              ) && (
                <Empty
                  icon={<Search />}
                  title="Aucun contact pour cette recherche."
                  text="Essaie une autre fonction ou une autre région."
                  action="Réinitialiser les filtres"
                  onAction={() => {
                    setRegion("Toutes les régions");
                    setQuery("");
                  }}
                />
              )}
              <div className="info-banner">
                <ShieldCheck size={20} />
                <p>
                  Un contact ouvre une conversation. Il ne garantit ni un
                  recrutement en cours, ni une réponse positive. Les contacts de
                  cet aperçu sont fictifs.
                </p>
              </div>
            </>
          )}

          {view === "profile" && (
            <>
              <div className="page-heading">
                <div>
                  <span className="eyebrow">MON ESPACE / PROFIL JOUEUR</span>
                  <h1>Mon profil.</h1>
                  <p>
                    Ton parcours, tes qualités et tes objectifs. Au même
                    endroit.
                  </p>
                </div>
                <div className="heading-buttons">
                  <button
                    className="button secondary"
                    onClick={exportPdf}
                    disabled={pdfLoading}
                  >
                    <Download size={16} />
                    {pdfLoading ? "Création…" : "Télécharger mon CV"}
                  </button>
                  <button
                    className="button primary"
                    onClick={() => setModal({ type: "onboarding" })}
                  >
                    Modifier mon profil <ArrowUpRight size={16} />
                  </button>
                </div>
              </div>
              <div className="profile-grid">
                <aside>
                  <ProfileCard
                    onPhoto={() => setModal({ type: "onboarding" })}
                    profile={p}
                    large
                    style={state.career.cardStyle}
                    xp={xp}
                    onStyle={(style) => dispatch({ type: "card-style", style })}
                    onEdit={() => setModal({ type: "onboarding" })}
                  />
                  <div className="profile-disclaimer">
                    <LockKeyhole size={15} />
                    <p>
                      Ce profil de démonstration reste dans ce navigateur. Aucun
                      compte public n’est créé.
                    </p>
                  </div>
                </aside>
                <div>
                  <div className="profile-intro panel">
                    <div>
                      <Badge color="mint">{p.goal}</Badge>
                      <h2>
                        {p.firstName} {p.lastName}
                      </h2>
                      <p>
                        <MapPin size={14} />
                        {p.city || p.region} <span>·</span> {p.age} ans{" "}
                        <span>·</span> {p.position}
                      </p>
                    </div>
                    <div
                      className="completion-circle"
                      style={
                        {
                          "--progress": `${progress * 3.6}deg`,
                        } as React.CSSProperties
                      }
                    >
                      <strong>{progress}%</strong>
                      <span>complété</span>
                    </div>
                  </div>
                  <div className="filter-tabs profile-tabs">
                    {["Vue d’ensemble", "Ma saison", "Mes vidéos"].map((t) => (
                      <button
                        key={t}
                        className={profileTab === t ? "selected" : ""}
                        onClick={() => setProfileTab(t)}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                  {profileTab === "Vue d’ensemble" && (
                    <>
                      <section className="panel profile-section">
                        <SectionHeading title="Présentation" />
                        <p className={p.bio ? "bio" : "muted"}>
                          {p.bio ||
                            "Ton parcours, tes qualités, ce qui te motive… quelques mots suffisent pour commencer à raconter ton histoire."}
                        </p>
                        {!p.bio && (
                          <button
                            className="text-button"
                            onClick={() => setModal({ type: "onboarding" })}
                          >
                            <Plus size={15} />
                            Ajouter ma présentation
                          </button>
                        )}
                      </section>
                      <section className="panel profile-section">
                        <SectionHeading title="Informations sportives" />
                        <dl className="profile-facts">
                          {[
                            ["Poste principal", p.position],
                            ["Poste secondaire", p.secondary || "À renseigner"],
                            ["Pied fort", p.foot],
                            [
                              "Taille",
                              p.height ? `${p.height} cm` : "À renseigner",
                            ],
                            ["Club actuel", p.club || "À renseigner"],
                            ["Niveau", p.level],
                          ].map(([label, value]) => (
                            <div key={label}>
                              <dt>{label}</dt>
                              <dd>{value}</dd>
                            </div>
                          ))}
                        </dl>
                      </section>
                      <section className="panel objective-panel">
                        <IconBadge>
                          <Target size={24} />
                        </IconBadge>
                        <div>
                          <span className="eyebrow">MON OBJECTIF</span>
                          <h3>{p.goal}</h3>
                          <p>
                            Prépare ton profil et explore les opportunités qui
                            correspondent à ton projet.
                          </p>
                        </div>
                        <button
                          className="round-arrow"
                          aria-label="Explorer les opportunités pour mon objectif"
                          onClick={() => go("opportunities")}
                        >
                          <ArrowUpRight />
                        </button>
                      </section>
                    </>
                  )}
                  {profileTab === "Ma saison" && (
                    <section className="panel profile-section">
                      <SectionHeading
                        eyebrow="SAISON 2026 — 2027"
                        title="Mes statistiques"
                      />
                      <div className="season-stats">
                        {[
                          ["Matchs", p.matches],
                          ["Buts", p.goals],
                          ["Passes décisives", p.assists],
                        ].map(([label, v]) => (
                          <div key={label}>
                            <strong>{v || "—"}</strong>
                            <span>{label}</span>
                          </div>
                        ))}
                      </div>
                      <p className="muted">
                        Statistiques déclarées pour le profil de démonstration.
                      </p>
                      <button
                        className="text-button"
                        onClick={() => setModal({ type: "onboarding" })}
                      >
                        Mettre à jour mes statistiques <ArrowRight size={16} />
                      </button>
                    </section>
                  )}
                  {profileTab === "Mes vidéos" && (
                    <section className="panel profile-section">
                      <IconBadge>
                        <Video size={24} />
                      </IconBadge>
                      <h2>Mes vidéos</h2>
                      <p className="muted">
                        Ajoute un lien YouTube ou Vimeo pour présenter tes
                        actions sur le terrain.
                      </p>
                      {p.video && /^https:\/\//.test(p.video) ? (
                        <a
                          className="button secondary"
                          href={p.video}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Ouvrir ma vidéo <ExternalLink size={16} />
                        </a>
                      ) : null}
                      <button
                        className="button primary"
                        onClick={() => setModal({ type: "onboarding" })}
                      >
                        {p.video ? "Modifier le lien" : "Ajouter ma vidéo"}
                        <Plus size={16} />
                      </button>
                    </section>
                  )}
                </div>
              </div>
            </>
          )}

          {view === "journey" && (
            <>
              <div className="page-heading">
                <div>
                  <span className="eyebrow">MON ESPACE / SUIVI</span>
                  <h1>Mes démarches.</h1>
                  <p>
                    Retrouve tes candidatures et les coordonnées achetées. Note
                    les personnes que tu as contactées.
                  </p>
                </div>
                <Badge color="mint">
                  <LockKeyhole size={13} />
                  Espace personnel
                </Badge>
              </div>
              <div className="journey-summary">
                <div>
                  <Flag size={22} />
                  <strong>{state.applications.length}</strong>
                  <span>Candidatures envoyées</span>
                </div>
                <div>
                  <UsersRound size={22} />
                  <strong>{state.unlocked.length}</strong>
                  <span>Contacts débloqués</span>
                </div>
                <div>
                  <MessageCircle size={22} />
                  <strong>{state.contacted.length}</strong>
                  <span>Personnes contactées</span>
                </div>
              </div>
              <SectionHeading title="Mes candidatures" />
              {state.applications.length ? (
                <div className="activity-list">
                  {state.applications.map((id) => {
                    const o = opportunities.find((o) => o.id === id);
                    return o ? (
                      <div className="activity-row" key={id}>
                        <IconBadge tone={o.color}>
                          <Flag size={20} />
                        </IconBadge>
                        <div>
                          <h3>{o.club}</h3>
                          <p>
                            {o.type} · {o.city}
                          </p>
                        </div>
                        <Badge color="amber">Enregistrée · démo</Badge>
                        <button
                          className="icon-button"
                          aria-label={`Détails ${o.club}`}
                          onClick={() => openOpp(id)}
                        >
                          <ArrowUpRight size={20} />
                        </button>
                      </div>
                    ) : null;
                  })}
                </div>
              ) : (
                <Empty
                  icon={<Flag />}
                  title="Aucune candidature pour le moment."
                  text="Tes candidatures apparaîtront ici pour que tu puisses suivre chaque démarche."
                  action="Découvrir les opportunités"
                  onAction={() => go("opportunities")}
                />
              )}
              <SectionHeading title="Mes prises de contact" />
              {state.unlocked.length ? (
                <div className="activity-list">
                  {state.unlocked.map((id) => {
                    const c = contacts.find((c) => c.id === id);
                    return c ? (
                      <div className="activity-row" key={id}>
                        <IconBadge tone={c.color}>
                          <UserRound size={20} />
                        </IconBadge>
                        <div>
                          <h3>{c.role}</h3>
                          <p>{c.region} · Contact fictif</p>
                        </div>
                        <button
                          className={`status-button ${state.contacted.includes(id) ? "done" : ""}`}
                          onClick={() => dispatch({ type: "contacted", id })}
                        >
                          {state.contacted.includes(id) ? (
                            <Check size={14} />
                          ) : (
                            <Clock3 size={14} />
                          )}{" "}
                          {state.contacted.includes(id)
                            ? "Contacté"
                            : "À contacter"}
                        </button>
                        <button
                          className="icon-button"
                          aria-label={`Voir ${c.role}`}
                          onClick={() => setModal({ type: "contact", id })}
                        >
                          <ArrowUpRight size={20} />
                        </button>
                      </div>
                    ) : null;
                  })}
                </div>
              ) : (
                <Empty
                  icon={<UsersRound />}
                  title="Aucun contact débloqué pour le moment."
                  text="Les contacts débloqués seront regroupés ici, avec le suivi de tes démarches."
                  action="Explorer le réseau"
                  onAction={() => go("network")}
                />
              )}
            </>
          )}

          {view === "guides" && (
            <>
              <div className="page-heading">
                <div>
                  <span className="eyebrow">
                    RESSOURCES / LES GUIDES NEXT MOVE
                  </span>
                  <h1>Le vestiaire.</h1>
                  <p>
                    Les guides pour préparer ton CV, écrire à un coach et
                    réussir ta préparation avant un essai.
                  </p>
                </div>
              </div>
              <div className="guides-grid">
                {guides.map((g, i) => (
                  <button
                    className={`guide-card ${g.color}`}
                    key={g.id}
                    onClick={() => setModal({ type: "guide", id: g.id })}
                  >
                    <div className="guide-card-art">
                      <span>0{i + 1}</span>
                      <ArrowUpRight size={34} />
                    </div>
                    <span className="eyebrow">{g.tag}</span>
                    <h2>{g.title}</h2>
                    <p>{g.intro}</p>
                    {state.career.guidesRead.includes(g.id) && (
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
              <div className="coach-call panel">
                <IconBadge>
                  <MessageCircle size={25} />
                </IconBadge>
                <div>
                  <h2>Un échange avec un conseiller.</h2>
                  <p>
                    Les rendez-vous avec un conseiller feront partie des
                    services à venir.
                  </p>
                </div>
                <Badge>En préparation</Badge>
              </div>
            </>
          )}

          <footer className="content-footer">
            <span>
              NEXT MOVE <i>↗</i> MAKE YOUR MOVE.
            </span>
            <button onClick={() => setModal({ type: "help" })}>
              À propos de cet aperçu <ArrowUpRight size={13} />
            </button>
          </footer>
        </main>
      </div>
      <nav className="mobile-nav" aria-label="Navigation mobile">
        {navItems.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            className={view === id ? "active" : ""}
            onClick={() => go(id)}
            aria-current={view === id ? "page" : undefined}
          >
            <Icon size={20} />
            <span>{label}</span>
          </button>
        ))}
      </nav>

      {modal && (
        <Modal
          title={
            modal.type === "opportunity"
              ? "Détail de l’opportunité"
              : modal.type === "onboarding"
                ? "Créer mon profil de démonstration"
                : modal.type === "contact"
                  ? "Détail du contact"
                  : "NEXT MOVE"
          }
          onClose={() => setModal(null)}
          wide={modal.type === "onboarding" || modal.type === "opportunity"}
        >
          {modal.type === "onboarding" && (
            <ProfileWizard
              profile={p}
              onSave={(profile) => {
                dispatch({ type: "profile", profile });
                setModal(null);
                notify(
                  "Ton profil de démonstration a été enregistré dans ce navigateur.",
                );
              }}
            />
          )}
          {modal.type === "opportunity" &&
            (() => {
              const o = opportunities.find((o) => o.id === modal.id)!;
              const applied = state.applications.includes(o.id);
              const closed =
                now !== null && opportunityTiming(o.closesAt, now).closed;
              return (
                <>
                  <div className="modal-art opportunity-modal-art">
                    <img src={o.image} alt="" width={1100} height={733} />
                    <Badge color="glass">{o.type}</Badge>
                    <span className="opportunity-image-note">
                      Visuel d’illustration
                    </span>
                  </div>
                  <div className="modal-content">
                    <span className="eyebrow">
                      OPPORTUNITÉ DE DÉMONSTRATION
                    </span>
                    <h2>{o.title}</h2>
                    <p className="detail-subtitle">
                      {o.club} · {o.level}
                    </p>
                    <OpportunityDeadline closesAt={o.closesAt} now={now} />
                    <div className="detail-facts">
                      <span>
                        <MapPin size={16} />
                        {o.city}
                      </span>
                      <span>
                        <CalendarDays size={16} />
                        {o.date}
                      </span>
                      <span>
                        <UsersRound size={16} />
                        {o.spots} places retenues
                      </span>
                    </div>
                    <p>{o.description}</p>
                    <h3>Les profils recherchés</h3>
                    <ul className="check-list">
                      {o.criteria.map((c) => (
                        <li key={c}>
                          <Check size={15} />
                          {c}
                        </li>
                      ))}
                    </ul>
                    <div className="application-explainer">
                      <ShieldCheck size={21} />
                      <div>
                        <strong>Une candidature, un dossier examiné.</strong>
                        <p>
                          Les Moves permettent de présenter ton profil à la
                          sélection. Ils ne sont pas restitués si tu n’es pas
                          retenu. En cas d’annulation par l’organisateur, ils
                          sont rendus à ton portefeuille.
                        </p>
                      </div>
                    </div>
                    <p className="demo-caption">
                      Cet exemple ne correspond pas à une offre ouverte. Aucun
                      dossier ne sera transmis et aucun paiement réel n’est
                      effectué.
                    </p>
                    <div className="modal-actions">
                      <div>
                        <Credit amount={o.cost} />
                        <small>Solde démo : {state.credits} Moves</small>
                      </div>
                      {applied ? (
                        <button
                          className="button secondary"
                          onClick={() => go("journey")}
                        >
                          <CheckCheck size={17} />
                          Voir ma démarche
                        </button>
                      ) : (
                        <button
                          className="button primary"
                          disabled={
                            now === null || closed || state.credits < o.cost
                          }
                          onClick={() => apply(o.id)}
                        >
                          {closed
                            ? "Candidatures closes"
                            : "Tester la candidature"}
                          <ArrowUpRight size={17} />
                        </button>
                      )}
                    </div>
                    {state.credits < o.cost && !applied && !closed && (
                      <button
                        className="text-button"
                        onClick={() => setModal({ type: "wallet" })}
                      >
                        Recharger les Moves de démonstration{" "}
                        <ArrowRight size={15} />
                      </button>
                    )}
                  </div>
                </>
              );
            })()}
          {modal.type === "contact" &&
            (() => {
              const c = contacts.find((c) => c.id === modal.id)!;
              const unlocked = state.unlocked.includes(c.id);
              return (
                <div className="modal-content">
                  <IconBadge tone={c.color}>
                    <UserRound size={25} />
                  </IconBadge>
                  <span className="eyebrow spaced">
                    CONTACT DE DÉMONSTRATION
                  </span>
                  <h2>{c.role}</h2>
                  <p>
                    {c.region} · {c.level} · {c.category}
                  </p>
                  {unlocked ? (
                    <>
                      <div className="revealed-contact">
                        <CheckCheck size={20} />
                        <div>
                          <strong>Contact fictif débloqué</strong>
                          <span>contact.demo@example.com</span>
                        </div>
                      </div>
                      <p className="demo-caption">
                        Cette adresse est réservée à l’illustration du parcours.
                        Ne l’utilise pas pour une prise de contact réelle.
                      </p>
                      <button
                        className="button primary full"
                        onClick={() => go("journey")}
                      >
                        Retrouver dans mes démarches
                        <ArrowRight size={17} />
                      </button>
                      <button
                        className="text-button"
                        onClick={() =>
                          setModal({ type: "guide", id: "message" })
                        }
                      >
                        Préparer mon premier message <ArrowUpRight size={15} />
                      </button>
                    </>
                  ) : (
                    <>
                      <div className="locked-preview large">
                        <LockKeyhole size={22} />
                        <span>Coordonnées accessibles après déblocage</span>
                      </div>
                      <p>
                        Ce contact illustre un accès à un interlocuteur. Il ne
                        garantit pas un besoin de recrutement ou une réponse.
                      </p>
                      <div className="modal-actions">
                        <div>
                          <Credit amount={c.cost} />
                          <small>Solde démo : {state.credits} Moves</small>
                        </div>
                        <button
                          className="button primary"
                          disabled={state.credits < c.cost}
                          onClick={() => unlock(c.id)}
                        >
                          Tester le déblocage
                          <ArrowUpRight size={17} />
                        </button>
                      </div>
                      {state.credits < c.cost && (
                        <button
                          className="text-button"
                          onClick={() => setModal({ type: "wallet" })}
                        >
                          Recharger mon solde démo <ArrowRight size={15} />
                        </button>
                      )}
                    </>
                  )}
                </div>
              );
            })()}
          {modal.type === "wallet" && (
            <div className="modal-content">
              <span className="eyebrow">TON PORTEFEUILLE DE DÉMONSTRATION</span>
              <h2>Ton prochain move commence ici.</h2>
              <div className="wallet-balance">
                <Coins size={32} />
                <strong>{state.credits}</strong>
                <span>Moves fictifs disponibles</span>
              </div>
              <p>
                Explore les candidatures et les contacts avec un solde de test.
                Aucun achat ni abonnement réel n’est proposé dans cet aperçu.
              </p>
              <button
                className="button primary full"
                onClick={() => {
                  dispatch({ type: "topup" });
                  notify("50 Moves fictifs ajoutés. Aucun paiement effectué.");
                }}
              >
                <Plus size={18} />
                Ajouter 50 Moves de démonstration
              </button>
              <h3 className="spaced">Derniers mouvements</h3>
              {state.ledger.length ? (
                <div className="wallet-history">
                  {state.ledger.slice(0, 6).map((t) => (
                    <div key={t.id}>
                      <span>{t.label}</span>
                      <strong className={t.amount > 0 ? "positive" : ""}>
                        {t.amount > 0 ? "+" : ""}
                        {t.amount}
                      </strong>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="muted">
                  Tes premiers mouvements apparaîtront ici.
                </p>
              )}
            </div>
          )}
          {modal.type === "guide" &&
            (() => {
              const g = guides.find((g) => g.id === modal.id)!;
              return (
                <article className="modal-content article">
                  <Badge color={g.color}>{g.tag}</Badge>
                  <h2>{g.title}</h2>
                  <span className="article-time">
                    <Clock3 size={14} />
                    {g.duration} de lecture
                  </span>
                  <p className="article-intro">{g.intro}</p>
                  {g.paragraphs.map((text, i) => (
                    <p key={text}>
                      <span className="paragraph-number">0{i + 1}</span>
                      {text}
                    </p>
                  ))}
                  <button
                    className="button secondary"
                    onClick={() => {
                      dispatch({ type: "read-guide", id: g.id });
                      notify(
                        "Guide terminé. Retrouve les XP de cet objectif dans ton mode carrière.",
                      );
                    }}
                    disabled={state.career.guidesRead.includes(g.id)}
                  >
                    {state.career.guidesRead.includes(g.id)
                      ? "Guide terminé"
                      : "Marquer ce guide comme terminé"}
                    <Check size={16} />
                  </button>
                  <button
                    className="button primary"
                    onClick={() => go(g.id === "cv" ? "profile" : "network")}
                  >
                    {g.id === "cv"
                      ? "Préparer mon profil"
                      : "Explorer le réseau"}
                    <ArrowRight size={16} />
                  </button>
                </article>
              );
            })()}
          {modal.type === "notifications" && (
            <div className="modal-content">
              <span className="eyebrow">TON ACTUALITÉ</span>
              <h2>On garde le contact.</h2>
              {state.applications.length ? (
                state.applications.map((id) => (
                  <div className="notification" key={id}>
                    <IconBadge>
                      <Check size={19} />
                    </IconBadge>
                    <div>
                      <strong>Candidature de démonstration enregistrée</strong>
                      <p>
                        {opportunities.find((o) => o.id === id)?.club} —
                        retrouve-la dans tes démarches.
                      </p>
                    </div>
                  </div>
                ))
              ) : (
                <p>
                  Aucune notification pour le moment. Les étapes de tes
                  candidatures apparaîtront ici.
                </p>
              )}
              <button
                className="button secondary"
                onClick={() => go("journey")}
              >
                Voir mes démarches <ArrowRight size={16} />
              </button>
            </div>
          )}
          {modal.type === "search" && (
            <div className="modal-content">
              <span className="eyebrow">TROUVE TON PROCHAIN MOUVEMENT</span>
              <h2>Qu’est-ce qui t’intéresse ?</h2>
              <label className="search-field full">
                <Search size={18} />
                <input
                  autoFocus
                  aria-label="Recherche globale"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Un poste, une ville, un conseil…"
                />
              </label>
              <div className="search-results">
                {opportunities
                  .filter((o) =>
                    `${o.title} ${o.club} ${o.position} ${o.city}`
                      .toLowerCase()
                      .includes(search.toLowerCase()),
                  )
                  .map((o) => (
                    <button key={o.id} onClick={() => openOpp(o.id)}>
                      <IconBadge tone={o.color}>
                        <Flag size={17} />
                      </IconBadge>
                      <span>
                        <strong>{o.club}</strong>
                        <small>
                          {o.type} · {o.city} · {o.position}
                        </small>
                      </span>
                      <ArrowUpRight size={17} />
                    </button>
                  ))}
                {guides
                  .filter((g) =>
                    `${g.title} ${g.tag}`
                      .toLowerCase()
                      .includes(search.toLowerCase()),
                  )
                  .map((g) => (
                    <button
                      key={g.id}
                      onClick={() => setModal({ type: "guide", id: g.id })}
                    >
                      <IconBadge tone={g.color}>
                        <FileText size={17} />
                      </IconBadge>
                      <span>
                        <strong>{g.title}</strong>
                        <small>Conseil · {g.duration}</small>
                      </span>
                      <ArrowUpRight size={17} />
                    </button>
                  ))}
                {![
                  ...opportunities.map(
                    (o) => `${o.title} ${o.club} ${o.position} ${o.city}`,
                  ),
                  ...guides.map((g) => `${g.title} ${g.tag}`),
                ].some((s) =>
                  s.toLowerCase().includes(search.toLowerCase()),
                ) && (
                  <p>Aucun résultat. Essaie « milieu », « Paris » ou « CV ».</p>
                )}
              </div>
            </div>
          )}
          {modal.type === "more" && (
            <div className="modal-content">
              <span className="eyebrow">MON ESPACE NEXT MOVE</span>
              <h2>Mon espace personnel</h2>
              <div className="account-progression">
                <span className="account-level">
                  <small>NIVEAU</small>
                  <strong>{String(level.number).padStart(2, "0")}</strong>
                </span>
                <div>
                  <strong>{level.title}</strong>
                  <p>
                    {xp} XP{" "}
                    {xp < maxCareerXp
                      ? `· ${level.next - xp} XP avant le prochain palier`
                      : "· Toutes les missions sont validées"}
                  </p>
                  <small>
                    Niveau d’activité NEXT MOVE, distinct du niveau sportif.
                  </small>
                </div>
              </div>
              <div className="more-menu">
                {[
                  {
                    id: "profile",
                    label: "Mon profil joueur",
                    icon: UserRound,
                  },
                  {
                    id: "guides",
                    label: "Vestiaire",
                    description: "Conseils et préparation",
                    icon: GraduationCap,
                  },
                  { id: "favorites", label: "Mes favoris", icon: Bookmark },
                ].map(({ id, label, icon: Icon }) => (
                  <button key={id} onClick={() => go(id as View)}>
                    <Icon size={20} />
                    {label}
                    <ArrowUpRight size={18} />
                  </button>
                ))}
                <button onClick={() => setModal({ type: "wallet" })}>
                  <Wallet size={20} />
                  Mes Moves
                  <ArrowUpRight size={18} />
                </button>
                <button onClick={() => setModal({ type: "help" })}>
                  <CircleHelp size={20} />À propos de l’aperçu
                  <ArrowUpRight size={18} />
                </button>
              </div>
            </div>
          )}
          {modal.type === "plans" && (
            <div className="modal-content">
              <IconBadge>
                <Layers3 size={25} />
              </IconBadge>
              <span className="eyebrow spaced">LES AVANTAGES NEXT MOVE</span>
              <h2>
                Prépare la suite.
                <br />
                Avec les bons outils.
              </h2>
              <p>
                Les futures offres réuniront des conseils, des services et des
                Moves périodiques pour tes démarches.
              </p>
              <ul className="check-list">
                <li>
                  <Check size={16} />
                  Des Moves pour les contacts et opportunités
                </li>
                <li>
                  <Check size={16} />
                  Des conseils pour préparer tes candidatures
                </li>
                <li>
                  <Check size={16} />
                  Un espace pour suivre ta progression
                </li>
              </ul>
              <div className="info-banner">
                <Clock3 size={20} />
                <p>
                  Les tarifs et les avantages sont en cours de définition. Aucun
                  abonnement n’est disponible dans ce prototype.
                </p>
              </div>
              <button
                className="button primary full"
                onClick={() => go("guides")}
              >
                Découvrir les premiers conseils
                <ArrowRight size={16} />
              </button>
            </div>
          )}
          {modal.type === "help" && (
            <div className="modal-content">
              <IconBadge>
                <CircleHelp size={25} />
              </IconBadge>
              <h2>Un aperçu pour construire la suite.</h2>
              <p>
                Tu explores le premier prototype interactif de NEXT MOVE. Les
                profils, clubs, coordonnées, dates et Moves sont des exemples
                fictifs.
              </p>
              <p>
                Tu peux personnaliser le profil, télécharger un CV, enregistrer
                des favoris et tester une candidature ou un déblocage de
                contact. Les changements sont sauvegardés uniquement dans ce
                navigateur.
              </p>
              <p>
                Aucun compte réel n’est créé. Aucun paiement, e-mail ou dossier
                de candidature n’est envoyé. L’authentification, les
                abonnements, les commissions et l’administration seront
                raccordés dans les prochaines étapes.
              </p>
              <button
                className="button secondary full"
                onClick={() => setModal({ type: "reset" })}
              >
                Réinitialiser ma démonstration
              </button>
            </div>
          )}
          {modal.type === "reset" && (
            <div className="modal-content">
              <h2>Repartir du premier pas ?</h2>
              <p>
                Le profil, les favoris, les candidatures et le solde de
                démonstration de ce navigateur seront réinitialisés.
              </p>
              <div className="modal-actions">
                <button
                  className="button secondary"
                  onClick={() => setModal(null)}
                >
                  Conserver mes changements
                </button>
                <button
                  className="button primary"
                  onClick={() => {
                    dispatch({ type: "reset" });
                    go("dashboard");
                    notify("Démonstration réinitialisée.");
                  }}
                >
                  Réinitialiser
                </button>
              </div>
            </div>
          )}
        </Modal>
      )}
      {toast && (
        <div className="toast" role="status">
          <span>
            <Check size={18} />
          </span>
          <p>{toast}</p>
          <button aria-label="Fermer le message" onClick={() => setToast("")}>
            <X size={16} />
          </button>
        </div>
      )}
    </div>
  );
}
