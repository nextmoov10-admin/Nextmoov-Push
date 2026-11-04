"use client";

import { useEffect, useState } from "react";
import { IconBadge, Credit, Badge, Modal, SectionHeading, Empty } from "./ui";
import { Network } from "./network";
import { ClubCarousel } from "./club-carousel";
import { AuthEntry } from "./auth-entry";
import { GuideBody } from "./guide-body";
import { PlansPanel } from "./plans-panel";
import { BillingNotice, SpendConfirm, WalletPanel } from "./wallet-panel";
import { NextMoveMascot } from "./next-move-mascot";
import { ContactDetail } from "./contact-detail";
import { OpportunityDeadline } from "./opportunity-deadline";
import { openOpportunities, opportunityTiming } from "@/lib/opportunity-time";
import {
  currentPlan,
  ownedIds,
  usePaymentReturn,
  useAccount,
  type PurchaseType,
} from "@/lib/account";
import { hasLockerAccess } from "@/lib/plans";
import { careerXp, careerLevel, activityXp } from "@/lib/career";
import { ProfileCard } from "./player-card";
import { OpportunityCard } from "./opportunity-card";
import { OpportunitySwipe } from "./opportunity-swipe";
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
  Flag,
  Footprints,
  Globe2,
  GraduationCap,
  House,
  LockKeyhole,
  MapPin,
  Menu,
  MessageCircle,
  Plus,
  Settings2,
  ShieldCheck,
  Sparkles,
  Target,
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
  opportunities as catalogueOpportunities,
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
import { clubs } from "@/lib/catalogue";
import { clubContacts, clubOf } from "@/lib/network";

type ModalState =
  | { type: "opportunity"; id: string; fresh?: boolean }
  | { type: "contact"; id: string; fresh?: boolean }
  | { type: "guide"; id: string }
  | { type: "spend"; item: PurchaseType; id: string }
  | { type: "wallet"; missing?: number }
  | {
      type:
        "onboarding" | "notifications" | "more" | "plans" | "help" | "reset";
    }
  | null;
const navItems = [
  {
    id: "dashboard",
    label: "Accueil",
    description: "Profil et réseau",
    icon: House,
  },
  {
    id: "network",
    label: "Réseau",
    description: "Contacts de clubs",
    icon: Globe2,
  },
  {
    id: "opportunities",
    label: "Opportunités",
    description: "Essais, stages et recrutement",
    icon: Target,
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
  dashboard: "Accueil",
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
  const [clubId, setClubId] = useState<string | null>(null);
  const [modal, setModal] = useState<ModalState>(null);
  const [toast, setToast] = useState("");
  const [filter, setFilter] = useState("Toutes");
  const [region, setRegion] = useState("Toutes les régions");
  const [query, setQuery] = useState("");
  const [profileTab, setProfileTab] = useState("Vue d’ensemble");
  const [pdfLoading, setPdfLoading] = useState(false);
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
  const notify = (text: string) => setToast(text);
  const { user, account, refresh, spend, failed, loading } = useAccount();
  const payment = usePaymentReturn(user?.id, loading, account, refresh);
  const signedIn = Boolean(user);
  // No local figure may stand in for a signed-in player's real one.
  const credits = signedIn
    ? (account?.balance ?? null)
    : loading
      ? null
      : state.credits;
  const applications = signedIn
    ? ownedIds(account, "application")
    : loading
      ? []
      : state.applications;
  const unlocked = signedIn
    ? ownedIds(account, "contact")
    : loading
      ? []
      : state.unlocked;
  const plan = currentPlan(account);
  const lockerOpen = hasLockerAccess(plan, account?.status ?? null);
  // A failed read says nothing about rights: no lock on a paying player's guides.
  const rightsKnown = signedIn ? Boolean(account) : !loading;
  const [spending, setSpending] = useState(false);
  // A server refusal outranks this device's clock for the whole session.
  const [closedAt, setClosedAt] = useState<Record<string, string>>({});
  const opportunities = catalogueOpportunities.map((o) =>
    closedAt[o.id] ? { ...o, closesAt: closedAt[o.id] } : o,
  );
  useEffect(() => {
    try {
      const saved = parseSaved(localStorage.getItem(storageKey));
      if (saved) setState(saved);
    } catch {}
    setReady(true);
    const sync = () => {
      const [next, club] = (location.hash.slice(1) || "dashboard").split("/");
      if (!Object.hasOwn(titles, next)) return;
      setClubId(next === "network" && club ? club : null);
      setView(next as View);
      setModal(null);
    };
    sync();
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
    if (signedIn) {
      setModal({ type: "spend", item: "application", id });
      return;
    }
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
      `Candidature de démonstration enregistrée · +${activityXp.application} XP. Aucun dossier envoyé à un club.`,
    );
  };
  const unlock = (id: string) => {
    const c = contacts.find((c) => c.id === id);
    if (!c) return;
    if (signedIn) {
      setModal({ type: "spend", item: "contact", id });
      return;
    }
    if (state.credits < c.cost) {
      notify("Moves de démonstration insuffisants.");
      return;
    }
    if (state.unlocked.includes(id)) return;
    dispatch({ type: "unlock", id });
    notify(
      `Déblocage de démonstration ajouté à tes démarches.${c.cost > 0 ? ` +${activityXp.contact} XP.` : ""}`,
    );
  };
  const confirmSpend = async (item: PurchaseType, id: string, cost: number) => {
    setSpending(true);
    const reply = await spend(item, id);
    setSpending(false);
    if (!reply) return false;
    if (reply.result === "insufficient") {
      setModal({ type: "wallet", missing: Math.max(1, cost - reply.balance) });
      return true;
    }
    if (reply.result === "closed") {
      const at = Date.now();
      setClosedAt((c) => ({ ...c, [id]: new Date(at - 1000).toISOString() }));
      setNow(at);
    }
    if (reply.result === "ok") {
      dispatch({ type: "server-spend", item, cost });
      notify(
        item === "application"
          ? `Candidature enregistrée · +${activityXp.application} XP.`
          : `Contact débloqué et ajouté à tes démarches.${cost > 0 ? ` +${activityXp.contact} XP.` : ""}`,
      );
    }
    const fresh = reply.result === "ok";
    setModal(
      item === "application"
        ? { type: "opportunity", id, fresh }
        : { type: "contact", id, fresh },
    );
    return true;
  };
  const xp = careerXp(state.career);
  const level = careerLevel(xp);
  const openOpps = openOpportunities(opportunities, now);
  const ownedByClub = (id: string) =>
    clubContacts(id).filter((c) => unlocked.includes(c.id)).length;
  const openClub = (id: string | null) => {
    window.location.hash = id ? `network/${id}` : "network";
    window.scrollTo({ top: 0, behavior: "instant" });
  };
  const visibleOpps =
    view === "opportunities"
      ? openOpps
      : opportunities.filter(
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
      applied={applications.includes(o.id)}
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
              {plan ? "Mon abonnement" : "Découvrir les offres"}{" "}
              <ArrowUpRight size={15} />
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
            <AuthEntry
              onAction={(action) =>
                action === "profile"
                  ? go("profile")
                  : setModal({ type: action })
              }
            />
            <button
              className="wallet-button"
              onClick={() => setModal({ type: "wallet" })}
              aria-label={
                credits === null
                  ? "Portefeuille"
                  : signedIn
                    ? `Portefeuille : ${credits} Moves`
                    : `Portefeuille : ${credits} Moves de démonstration`
              }
            >
              <Coins size={16} />
              <strong>{credits ?? "—"}</strong>
              <span>Moves</span>
              <Plus size={14} />
            </button>
            <button
              className="icon-button notifications-trigger"
              aria-label="Notifications"
              onClick={() => setModal({ type: "notifications" })}
            >
              <Bell size={19} />
              {applications.length > 0 && <i />}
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
                  <NextMoveMascot role="player" avatar />
                )}
              </span>
            </button>
          </div>
        </header>
        <BillingNotice
          phase={payment.phase}
          account={account}
          onDismiss={payment.dismiss}
          onRefresh={() => void refresh()}
          user={user}
        />

        <main
          id="main-content"
          className={`main-content view-${view} ${view === "dashboard" ? "nm-dashboard" : ""}`}
        >
          {view === "dashboard" && (
            <>
              <div className="dashboard-grid">
                <div className="dashboard-main">
                  <div className="page-heading">
                    <div>
                      <span className="eyebrow">TON ESPACE / SAISON 26—27</span>
                      <h1>
                        Bonjour, <span>{p.firstName}.</span>
                      </h1>
                    </div>
                  </div>
                  <section className="hero" aria-label="Make your move">
                    <div className="hero-content">
                      <span className="hero-eyebrow">
                        TA SAISON COMMENCE ICI.
                      </span>
                      <h2 aria-label="Make your move.">
                        <span>MAKE YOUR</span>
                        <span className="hero-move">
                          MOVE<span className="hero-stop">.</span>
                        </span>
                      </h2>
                      <p>
                        Ton talent mérite une rencontre.
                        <br />
                        Provoque la prochaine.
                      </p>
                      <button
                        className="button primary"
                        onClick={() => go("network")}
                      >
                        Explorer le réseau <ArrowUpRight size={19} />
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
                  <div
                    className="career-shortcuts"
                    aria-label="Accès aux contacts et aux opportunités"
                  >
                    <button onClick={() => go("network")}>
                      <span className="shortcut-index" aria-hidden="true">
                        01
                      </span>
                      <span>
                        <strong>Contacter un club</strong>
                        <small>Des coordonnées pour démarcher toi-même.</small>
                      </span>
                      <ArrowUpRight size={19} />
                    </button>
                    <button onClick={() => go("opportunities")}>
                      <span className="shortcut-index" aria-hidden="true">
                        02
                      </span>
                      <span>
                        <strong>Répondre à une opportunité</strong>
                        <small>
                          Un essai, un stage ou un besoin de recrutement.
                        </small>
                      </span>
                      <ArrowUpRight size={19} />
                    </button>
                  </div>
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
                    <button onClick={() => go("network")}>
                      <span className="stat-icon">
                        <UsersRound size={19} />
                      </span>
                      <div>
                        <strong>
                          {String(unlocked.length).padStart(2, "0")}
                        </strong>
                        <span>Contacts débloqués</span>
                      </div>
                      <ArrowUpRight size={16} />
                    </button>
                    <button onClick={() => go("journey")}>
                      <span className="stat-icon">
                        <Flag size={19} />
                      </span>
                      <div>
                        <strong>
                          {String(applications.length).padStart(2, "0")}
                        </strong>
                        <span>Candidatures</span>
                      </div>
                      <ArrowUpRight size={16} />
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
                </aside>
              </div>
              <ClubCarousel
                items={clubs.slice(0, 6)}
                ownedByClub={ownedByClub}
                onOpen={openClub}
                onAll={() => go("network")}
              />
              <div className="bottom-discovery">
                <div className="connection-mark" aria-hidden="true">
                  <span />
                  <i />
                  <span />
                </div>
                <div>
                  <span className="eyebrow">OPPORTUNITÉS</span>
                  <h3>Essais, stages et recrutements.</h3>
                  <p>Les clubs qui cherchent, avec des places limitées.</p>
                </div>
                <button
                  className="round-arrow"
                  onClick={() => go("opportunities")}
                  aria-label="Explorer les opportunités"
                >
                  <ArrowUpRight size={23} />
                </button>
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
                      : "Un geste pour explorer. Une opportunité pour avancer."}
                  </p>
                </div>
                <button
                  className="button secondary"
                  data-count={state.favorites.length}
                  aria-label={
                    view === "favorites"
                      ? "Toutes les opportunités"
                      : `Mes favoris (${state.favorites.length})`
                  }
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
              {view === "favorites" && state.favorites.length > 0 && (
                <>
                  <div className="filter-toolbar">
                    <div
                      className="filter-tabs"
                      role="group"
                      aria-label="Type d’opportunité"
                    >
                      {[
                        "Toutes",
                        "Essai en club",
                        "Stage",
                        "Mise en relation",
                      ].map((t) => (
                        <button
                          key={t}
                          className={filter === t ? "selected" : ""}
                          aria-pressed={filter === t}
                          onClick={() => setFilter(t)}
                        >
                          {t}
                        </button>
                      ))}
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
                      {visibleOpps.length !== 1 ? "s" : ""} enregistrée
                      {visibleOpps.length !== 1 ? "s" : ""}
                    </span>
                    <span>Données de démonstration</span>
                  </div>
                </>
              )}
              {visibleOpps.length ? (
                view === "opportunities" ? (
                  <OpportunitySwipe
                    items={visibleOpps}
                    now={now}
                    favorites={state.favorites}
                    applications={applications}
                    onToggleFavorite={(id) =>
                      dispatch({ type: "favorite", id })
                    }
                    onOpen={openOpp}
                    onBuy={(id) => (signedIn ? apply(id) : openOpp(id))}
                    onFavorites={() => go("favorites")}
                  />
                ) : (
                  <div className="opportunity-grid listing">
                    {visibleOpps.map(renderOpp)}
                  </div>
                )
              ) : (
                <Empty
                  icon={<Bookmark />}
                  title={
                    view !== "favorites"
                      ? "Aucune opportunité pour le moment."
                      : state.favorites.length
                        ? "Aucun favori pour ces critères."
                        : "Aucune opportunité enregistrée."
                  }
                  text={
                    view === "favorites"
                      ? "Enregistre une opportunité avec le marque-page pour la retrouver plus tard."
                      : "De nouvelles opportunités seront proposées prochainement."
                  }
                  action={
                    view === "favorites"
                      ? "Explorer les opportunités"
                      : "Explorer le réseau"
                  }
                  onAction={() =>
                    go(view === "favorites" ? "opportunities" : "network")
                  }
                />
              )}
            </>
          )}

          {view === "network" && (
            <Network
              clubId={clubId}
              onClub={openClub}
              acquired={unlocked}
              onContact={(id) => setModal({ type: "contact", id })}
              onJourney={() => go("journey")}
              onOpportunities={() => go("opportunities")}
            />
          )}

          {view === "profile" && (
            <>
              <div className="page-heading">
                <div>
                  <span className="eyebrow">MON ESPACE / PROFIL JOUEUR</span>
                  <h1>Mon profil.</h1>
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
                    <p>Profil local · non publié.</p>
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
                          {p.bio || "Aucune présentation pour le moment."}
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
                </div>
                <Badge color="mint">
                  <LockKeyhole size={13} />
                  Espace personnel
                </Badge>
              </div>
              <div className="journey-summary">
                <div>
                  <Flag size={22} />
                  <strong>{applications.length}</strong>
                  <span>Candidatures envoyées</span>
                </div>
                <div>
                  <UsersRound size={22} />
                  <strong>{unlocked.length}</strong>
                  <span>Contacts débloqués</span>
                </div>
                <div>
                  <MessageCircle size={22} />
                  <strong>{state.contacted.length}</strong>
                  <span>Personnes contactées</span>
                </div>
              </div>
              <SectionHeading title="Mes candidatures" />
              {applications.length ? (
                <div className="activity-list">
                  {applications.map((id) => {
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
                        <Badge color="amber">
                          {signedIn ? "Enregistrée" : "Enregistrée · démo"}
                        </Badge>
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
                  action="Découvrir les opportunités"
                  onAction={() => go("opportunities")}
                />
              )}
              <SectionHeading title="Mes prises de contact" />
              {unlocked.length ? (
                <div className="activity-list">
                  {unlocked.map((id) => {
                    const c = contacts.find((c) => c.id === id);
                    return c ? (
                      <div className="activity-row" key={id}>
                        <IconBadge tone={c.color}>
                          <UserRound size={20} />
                        </IconBadge>
                        <div>
                          <h3>{c.role}</h3>
                          <p>{clubOf(c).name}</p>
                        </div>
                        <button
                          className={`status-button ${state.contacted.includes(id) ? "done" : ""}`}
                          onClick={() =>
                            dispatch({ type: "contacted", id, owned: signedIn })
                          }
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
                  <p>CV, prise de contact, préparation aux essais.</p>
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
                    {rightsKnown && !lockerOpen && (
                      <span className="guide-locked">
                        <LockKeyhole size={13} />
                        Medium et Premium
                      </span>
                    )}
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
                ? state.onboarded
                  ? "Modifier mon profil"
                  : "Créer mon profil"
                : modal.type === "contact"
                  ? "Détail du contact"
                  : modal.type === "plans"
                    ? "Les offres"
                    : modal.type === "wallet"
                      ? "Mes Moves"
                      : modal.type === "spend"
                        ? "Confirmation"
                        : "NEXT MOVE"
          }
          onClose={() => setModal(null)}
          wide={modal.type === "onboarding" || modal.type === "opportunity"}
          className={modal.type === "plans" ? "offers-modal" : ""}
          locked={spending}
        >
          {modal.type === "onboarding" && (
            <ProfileWizard
              profile={p}
              onSave={(profile) => {
                dispatch({ type: "profile", profile });
                setModal(null);
                notify(
                  signedIn
                    ? "Ton profil a été enregistré dans ce navigateur."
                    : "Ton profil de démonstration a été enregistré dans ce navigateur.",
                );
              }}
            />
          )}
          {modal.type === "opportunity" &&
            (() => {
              const o = opportunities.find((o) => o.id === modal.id)!;
              const applied = applications.includes(o.id);
              const lacking = credits !== null && credits < o.cost;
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
                      {signedIn
                        ? "OPPORTUNITÉ"
                        : "OPPORTUNITÉ DE DÉMONSTRATION"}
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
                        {o.spots} joueur{o.spots > 1 ? "s" : ""} retenu
                        {o.spots > 1 ? "s" : ""}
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
                        <strong>Conditions de candidature</strong>
                        <p>
                          Moves non remboursés en cas de non-sélection.
                          Restitués si l’organisateur annule l’opportunité.
                        </p>
                      </div>
                    </div>
                    <p className="demo-caption">
                      {signedIn
                        ? "Catalogue fictif : aucun dossier transmis à un club."
                        : "Simulation : aucun dossier envoyé, aucun paiement réel."}
                    </p>
                    {modal.fresh && applied && (
                      <div className="connection-success" role="status">
                        <CheckCheck size={18} />
                        <strong>Candidature enregistrée</strong>
                      </div>
                    )}
                    <div className="modal-actions">
                      <div>
                        <Credit amount={o.cost} />
                        <small>
                          {signedIn ? "Solde" : "Solde démo"} : {credits ?? "—"}{" "}
                          Moves
                        </small>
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
                            now === null ||
                            closed ||
                            credits === null ||
                            lacking
                          }
                          onClick={() => apply(o.id)}
                        >
                          {closed
                            ? "Candidatures closes"
                            : signedIn
                              ? "Candidater"
                              : "Tester la candidature"}
                          <ArrowUpRight size={17} />
                        </button>
                      )}
                    </div>
                    {lacking && !applied && !closed && (
                      <button
                        className="text-button"
                        onClick={() => setModal({ type: "wallet" })}
                      >
                        {signedIn
                          ? "Recharger mes Moves"
                          : "Recharger les Moves de démonstration"}{" "}
                        <ArrowRight size={15} />
                      </button>
                    )}
                  </div>
                </>
              );
            })()}
          {modal.type === "contact" &&
            (() => {
              const contact = contacts.find((c) => c.id === modal.id);
              return contact ? (
                <ContactDetail
                  key={contact.id}
                  contact={contact}
                  unlocked={unlocked.includes(contact.id)}
                  fresh={modal.fresh}
                  signedIn={signedIn}
                  balance={credits}
                  onUnlock={() => unlock(contact.id)}
                  onJourney={() => go("journey")}
                  onGuide={() => setModal({ type: "guide", id: "message" })}
                  onWallet={() => setModal({ type: "wallet" })}
                />
              ) : null;
            })()}
          {modal.type === "wallet" && (
            <WalletPanel
              user={user}
              account={account}
              failed={failed}
              loading={loading}
              refresh={refresh}
              missing={modal.missing}
              onPlans={() => setModal({ type: "plans" })}
              demo={{
                credits: state.credits,
                ledger: state.ledger,
                onTopUp: () => {
                  dispatch({ type: "topup" });
                  notify("50 Moves fictifs ajoutés. Aucun paiement effectué.");
                },
              }}
            />
          )}
          {modal.type === "spend" &&
            (() => {
              const item =
                modal.item === "application"
                  ? opportunities.find((o) => o.id === modal.id)
                  : contacts.find((c) => c.id === modal.id);
              if (!item) return null;
              const back = () =>
                setModal(
                  modal.item === "application"
                    ? { type: "opportunity", id: modal.id }
                    : { type: "contact", id: modal.id },
                );
              return (
                <SpendConfirm
                  item={modal.item}
                  title={
                    "club" in item
                      ? item.club
                      : `${item.role} · ${clubOf(item).name}`
                  }
                  cost={item.cost}
                  balance={credits}
                  onConfirm={() =>
                    confirmSpend(modal.item, modal.id, item.cost)
                  }
                  onCancel={back}
                />
              );
            })()}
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
                  <GuideBody
                    key={g.id}
                    id={g.id}
                    onLocked={() => setModal({ type: "plans" })}
                  >
                    <button
                      className="button secondary"
                      onClick={() => {
                        dispatch({ type: "read-guide", id: g.id });
                        notify(
                          `Guide terminé · +${activityXp.guide} XP ajoutés automatiquement.`,
                        );
                      }}
                      disabled={state.career.guidesRead.includes(g.id)}
                    >
                      {state.career.guidesRead.includes(g.id)
                        ? "Guide terminé"
                        : "Marquer ce guide comme terminé"}
                      <Check size={16} />
                    </button>
                  </GuideBody>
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
              {applications.length ? (
                applications.map((id) => (
                  <div className="notification" key={id}>
                    <IconBadge>
                      <Check size={19} />
                    </IconBadge>
                    <div>
                      <strong>
                        {signedIn
                          ? "Candidature enregistrée"
                          : "Candidature de démonstration enregistrée"}
                      </strong>
                      <p>
                        {opportunities.find((o) => o.id === id)?.club} —
                        retrouve-la dans tes démarches.
                      </p>
                    </div>
                  </div>
                ))
              ) : (
                <p>Aucune notification pour le moment.</p>
              )}
              <button
                className="button secondary"
                onClick={() => go("journey")}
              >
                Voir mes démarches <ArrowRight size={16} />
              </button>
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
                    {xp} XP {`· ${level.next - xp} XP avant le prochain niveau`}
                  </p>
                  <small>Niveau d’activité NEXT MOVE</small>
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
                <button onClick={() => setModal({ type: "plans" })}>
                  <Sparkles size={20} />
                  Les offres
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
            <PlansPanel
              user={user}
              account={account}
              loading={loading}
              refresh={refresh}
              onWallet={() => setModal({ type: "wallet" })}
            />
          )}
          {modal.type === "help" && (
            <div className="modal-content">
              <IconBadge>
                <CircleHelp size={25} />
              </IconBadge>
              <h2>Un aperçu pour construire la suite.</h2>
              {signedIn ? (
                <p>
                  Les contacts viennent de sources publiques et ont pu changer.
                  Les opportunités sont encore des exemples. Ton profil et tes
                  favoris restent dans ce navigateur.
                </p>
              ) : (
                <>
                  <p>
                    Tu explores le premier prototype interactif de NEXT MOVE.
                    Les clubs viennent de sources publiques. Les opportunités,
                    les dates et les Moves de cet aperçu sont des exemples.
                  </p>
                  <p>
                    Tu peux personnaliser le profil, télécharger un CV,
                    enregistrer des favoris et tester une candidature ou un
                    déblocage de contact. Les changements sont sauvegardés
                    uniquement dans ce navigateur.
                  </p>
                  <p>
                    La page Connexion permet de créer un compte réel et envoie
                    les e-mails nécessaires à son activation. Les données de cet
                    aperçu restent séparées du compte. Aucun paiement ou dossier
                    de candidature n’est envoyé. Les abonnements et les données
                    joueur seront raccordés dans les prochaines étapes.
                  </p>
                </>
              )}
              <button
                className="button secondary full"
                onClick={() => setModal({ type: "reset" })}
              >
                {signedIn
                  ? "Réinitialiser ce navigateur"
                  : "Réinitialiser ma démonstration"}
              </button>
            </div>
          )}
          {modal.type === "reset" && (
            <div className="modal-content">
              <h2>Repartir du premier pas ?</h2>
              <p>
                {signedIn
                  ? "Le profil et les favoris de ce navigateur seront réinitialisés. Tes Moves et tes achats ne changent pas."
                  : "Le profil, les favoris, les candidatures et le solde de démonstration de ce navigateur seront réinitialisés."}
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
                    notify(
                      signedIn
                        ? "Ce navigateur a été réinitialisé."
                        : "Démonstration réinitialisée.",
                    );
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
