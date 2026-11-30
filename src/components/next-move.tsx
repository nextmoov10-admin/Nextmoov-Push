"use client";

import { useEffect, useRef, useState } from "react";
import { IconBadge, Credit, Badge, Modal, SectionHeading, Empty } from "./ui";
import { Network } from "./network";
import { OfferIntent } from "./offer-intent";
import { AcademyCard } from "./academy-card";
import { ClubCarousel } from "./club-carousel";
import { AccountChip, AuthEntry } from "./auth-entry";
import { GuideBody } from "./guide-body";
import { PlansPanel } from "./plans-panel";
import { BillingNotice, SpendConfirm, WalletPanel } from "./wallet-panel";
import { PitchBackdrop } from "./pitch-backdrop";
import { PlayerInitials } from "./role-mark";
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
import { hasLockerAccess, plans } from "@/lib/plans";
import { careerXp, careerLevel, activityXp } from "@/lib/career";
import { ProfileCard } from "./player-card";
import { OpportunityCard } from "./opportunity-card";
import { HomeOverview } from "./home-overview";
import { LockerRoom } from "./locker-room";
import { OpportunityExplorer, type OpportunityMode } from "./opportunity-explorer";
import { ProfileWizard } from "./profile-wizard";
import { QuickStart } from "./quick-start";
import { MemberGate } from "./member-gate";
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Bell,
  Bookmark,
  CalendarDays,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Clock3,
  Download,
  ExternalLink,
  Flag,
  Footprints,
  Globe2,
  GraduationCap,
  House,
  GalleryHorizontalEnd,
  LockKeyhole,
  Map as MapIcon,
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
import { MoveCoin } from "./move-coin";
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
  type Contact,
  type DemoState,
  type Opportunity,
  type Profile,
  type View,
} from "@/lib/demo";
import { clubs } from "@/lib/catalogue";
import { loadContent } from "@/lib/content";
import { clubContacts, clubOf, weeklyClubs } from "@/lib/network";
import { readPathAnswers } from "@/lib/path-intent";
import { readServerProfile, saveServerProfile } from "@/lib/profile-sync";

type ModalState =
  | { type: "opportunity"; id: string; fresh?: boolean }
  | { type: "contact"; id: string; fresh?: boolean }
  | { type: "guide"; id: string }
  | { type: "spend"; item: PurchaseType; id: string }
  | { type: "wallet"; missing?: number }
  | {
      type:
        "onboarding" | "welcome" | "notifications" | "plans" | "help" | "reset";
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
};
const storageKey = "nextmove.prototype.v1";

export default function NextMove() {
  const [state, setState] = useState<DemoState>(initialState);
  const [ready, setReady] = useState(false);
  const [view, setView] = useState<View>("dashboard");
  const [clubId, setClubId] = useState<string | null>(null);
  const [modal, setModal] = useState<ModalState>(null);
  const [toast, setToast] = useState("");
  // Set when the player asks for the favourites: Mes démarches opens on that section.
  const toFavorites = useRef(false);
  const [profileTab, setProfileTab] = useState("Vue d’ensemble");
  const [oppMode, setOppMode] = useState<OpportunityMode>("list");
  // « Contacter un agent » opens the Réseau on its agents.
  const [agentsFirst, setAgentsFirst] = useState(false);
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
    // What the team published comes first: the saved progress refers to it.
    let active = true;
    void loadContent().then(() => {
      if (!active) return;
      try {
        const saved = parseSaved(localStorage.getItem(storageKey));
        if (saved) setState(saved);
      } catch {}
      setReady(true);
    });
    const sync = () => {
      const [asked, club] = (location.hash.slice(1) || "dashboard").split("/");
      // Favourites used to have their own page; old links land on their section of Mes démarches.
      if (asked === "favorites") {
        toFavorites.current = true;
        history.replaceState(null, "", "#journey");
      }
      const next = asked === "favorites" ? "journey" : asked;
      if (!Object.hasOwn(titles, next)) return;
      setClubId(next === "network" && club ? club : null);
      setView(next as View);
      setModal(null);
    };
    sync();
    window.addEventListener("hashchange", sync);
    return () => {
      active = false;
      window.removeEventListener("hashchange", sync);
    };
  }, []);
  useEffect(() => {
    if (ready)
      try {
        localStorage.setItem(storageKey, JSON.stringify(state));
      } catch {}
  }, [state, ready]);
  // The profile lives on the server once the player is signed in: read when they arrive,
  // saved a moment after each change. Without an answer from the server the device keeps its own.
  const [synced, setSynced] = useState<string | null>(null);
  useEffect(() => {
    if (!ready || !user?.id || synced === user.id) return;
    let active = true;
    void readServerProfile().then((found) => {
      if (!active || !found) return;
      if (found.profile) {
        const { career: kept, ...saved } = found.profile;
        // The portrait of the server wins: it is the last one chosen, on whatever device.
        dispatch({ type: "profile", profile: { ...state.profile, ...saved, photo: saved.photo ?? state.profile.photo } });
        if (kept) dispatch({ type: "career-sync", career: kept });
      } else if (JSON.stringify(state.profile) === JSON.stringify(defaultProfile)) {
        // A new account does not start as the example player: an empty profile, with what
        // the player already said on the way in.
        const said = readPathAnswers();
        const firstName = String((user.user_metadata as { first_name?: string } | null)?.first_name ?? "").slice(0, 40);
        const fresh = {
          ...Object.fromEntries(Object.keys(defaultProfile).map((k) => [k, ""])),
          firstName,
          level: said?.level ?? "",
          goal: said?.goal ?? "",
        } as typeof defaultProfile;
        dispatch({ type: "profile", profile: fresh });
        void saveServerProfile(fresh, said ?? undefined);
        // Signed up without the public path: the same three questions, once.
        if (!said) setModal((open) => open ?? { type: "welcome" });
      } else void saveServerProfile(state.profile, readPathAnswers() ?? undefined);
      setSynced(user.id);
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, user?.id]);
  useEffect(() => {
    if (!user?.id || synced !== user.id) return;
    const timer = setTimeout(() => void saveServerProfile(state.profile, undefined, state.career), 1200);
    return () => clearTimeout(timer);
  }, [state.profile, state.career, synced, user?.id]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 4500);
    return () => clearTimeout(timer);
  }, [toast]);
  const dispatch = (action: Parameters<typeof reducer>[1]) =>
    setState((s) => reducer(s, action));
  const go = (next: View) => {
    setView(next);
    setAgentsFirst(false);
    setModal(null);
    window.location.hash = next;
    window.scrollTo({ top: 0, behavior: "instant" });
  };
  // A new screen takes the focus, as a real page would.
  const shownScreen = useRef<string | null>(null);
  useEffect(() => {
    if (!ready) return;
    const screen = `${view}/${clubId ?? ""}`;
    if (shownScreen.current !== null && shownScreen.current !== screen)
      document.getElementById("main-content")?.focus({ preventScroll: true });
    shownScreen.current = screen;
  }, [ready, view, clubId]);
  const openOpp = (id: string) => setModal({ type: "opportunity", id });
  const goFavorites = () => {
    toFavorites.current = true;
    go("journey");
  };
  useEffect(() => {
    if (!ready || view !== "journey" || !toFavorites.current) return;
    toFavorites.current = false;
    document.getElementById("favoris")?.scrollIntoView({ block: "start" });
  }, [ready, view]);
  const progress = completion(state.profile);
  // Opportunities open once the profile is complete. The fictional build of the tests keeps
  // them open, unless a test asks for the lock.
  const [forcedLock, setForcedLock] = useState(false);
  useEffect(() => {
    try {
      setForcedLock(localStorage.getItem("nextmove.verrou") === "1");
    } catch {}
  }, []);
  const locked = progress < 100 && (process.env.NEXT_PUBLIC_CATALOGUE !== "demo" || forcedLock);
  // The member area is for subscribers (decision of 2026-11-29). The fictional build stays
  // open for the tests, unless one of them asks for the door.
  const [forcedGate, setForcedGate] = useState(false);
  useEffect(() => {
    try {
      setForcedGate(localStorage.getItem("nextmove.abonnes") === "1");
    } catch {}
  }, []);
  const gated = process.env.NEXT_PUBLIC_CATALOGUE !== "demo" || forcedGate;
  // A failed read says nothing about rights: the door only closes on what is known.
  // The door does not wait for the catalogue: it only needs to know who is there.
  const closed = gated && (signedIn ? Boolean(account) && !plan && account?.admin !== true : !loading);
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
  const favoriteOpps = opportunities.filter((o) => state.favorites.includes(o.id));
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

  if (closed) return <MemberGate user={user} account={account} loading={loading} refresh={refresh} payment={payment} />;
  // The page is drawn ahead with an example profile. Until the browser has said who is there,
  // it stays behind a plain screen: a visitor must not see the member area before the door,
  // nor a subscriber someone else's name before their own.
  const waiting = gated && !ready;
  return (
    <div className={waiting ? "app-shell is-waiting" : "app-shell"} aria-busy={waiting || undefined}>
      <title>{`${titles[view]} — NextMoov`}</title>
      <PitchBackdrop />
      <a href="#main-content" className="skip-link">
        Aller au contenu
      </a>
      <aside className="sidebar" aria-label="Menu">
        <button
          className="brand"
          onClick={() => go("dashboard")}
          aria-label="NextMoov, accueil"
        >
          <img
            src="/images/brand-nextmoov.webp"
            alt=""
            width={360}
            height={119}
          />
        </button>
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
        {/* Shown to the team only; every admin route checks the right again. */}
        {account?.admin && (
          <a className="nav-item" href="/admin/" aria-label="Espace admin" title="Espace admin">
            <Settings2 size={19} />
            <span>Espace admin</span>
          </a>
        )}
        <div className="sidebar-bottom">
          <button
            className="nav-item"
            onClick={() => setModal({ type: "plans" })}
          >
            <Sparkles size={18} />
            {plan ? "Mon abonnement" : "Découvrir les offres"}
          </button>
          <button
            className="nav-item help-link"
            onClick={() => setModal({ type: "help" })}
          >
            <CircleHelp size={18} />
            Un coup de main ?
          </button>
        </div>
      </aside>

      <div className="main-shell">
        <header className="topbar">
          <div className="breadcrumb">
            <span>NextMoov</span>
            <ChevronRight size={13} />
            <strong>{titles[view]}</strong>
          </div>
          <button
            className="mobile-brand"
            onClick={() => go("dashboard")}
            aria-label="NextMoov, accueil"
          >
            <img
              src="/images/brand-nextmoov.webp"
              alt=""
              width={360}
              height={119}
            />
          </button>
          <div className="topbar-actions">
            <AuthEntry />
            {/* The subscription is always in sight: take one, move up, or see it running. */}
            {rightsKnown && (
              <button
                className={`plan-chip${plan ? " is-active" : ""}`}
                onClick={() => setModal({ type: "plans" })}
                aria-label={
                  !plan
                    ? "S’abonner : voir les offres"
                    : plan === "premium"
                      ? "Abonnement Premium actif : voir mon offre"
                      : `Abonnement ${plans[plan].name} actif : améliorer mon offre`
                }
              >
                {plan ? <i aria-hidden="true" /> : <Sparkles size={15} aria-hidden="true" />}
                <strong>{plan ? plans[plan].name : "S’abonner"}</strong>
                {plan && <span>{plan === "premium" ? "Actif" : "Améliorer"}</span>}
              </button>
            )}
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
              <MoveCoin size={16} />
              <strong key={credits} className="wallet-count">
                {credits ?? "—"}
              </strong>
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
            <AccountChip
              title={`Niveau NextMoov ${level.number} · ${xp} XP d’activité`}
              current={view === "profile"}
              onAction={(action) => (action === "profile" ? go("profile") : setModal({ type: action }))}
            >
              <span
                className="account-level"
                aria-label={`Niveau NextMoov ${level.number}`}
              >
                <small>NIV.</small>
                <strong>{String(level.number).padStart(2, "0")}</strong>
              </span>
              <span className="avatar-button">
                {p.photo ? (
                  <img src={p.photo} alt="" />
                ) : (
                  <PlayerInitials firstName={p.firstName} lastName={p.lastName} />
                )}
              </span>
            </AccountChip>
          </div>
        </header>
        <OfferIntent user={user} account={account} />
        <BillingNotice
          phase={payment.phase}
          account={account}
          onDismiss={payment.dismiss}
          onRefresh={() => void refresh()}
          user={user}
        />

        <main
          id="main-content"
          tabIndex={-1}
          className={`main-content view-${view} ${view === "dashboard" ? "nm-dashboard" : ""}`}
        >
          {view === "dashboard" && (
            <>
              <div className="dashboard-grid">
                <div className="dashboard-main">
                  <div className="page-heading">
                    <div>
                      <h1>
                        {p.firstName ? (
                          <>
                            Bonjour, <span>{p.firstName}.</span>
                          </>
                        ) : (
                          "Bonjour."
                        )}
                      </h1>
                      <p>Prêt pour ton prochain move ?</p>
                    </div>
                  </div>
                  <HomeOverview
                    progress={progress}
                    locked={locked}
                    onGo={(to) => {
                      go(to === "agents" ? "network" : to);
                      setAgentsFirst(to === "agents");
                    }}
                  />
                </div>
                <aside className="dashboard-aside" aria-label="Mon conseiller">
                  <button className="home-profile" onClick={() => go("profile")}>
                    <span className="home-profile-id">
                      {p.photo ? (
                        <img className="home-profile-photo" src={p.photo} alt="" />
                      ) : (
                        <PlayerInitials firstName={p.firstName} lastName={p.lastName} />
                      )}
                      <span>
                        <small>{p.firstName}</small>
                        <strong>{p.lastName || "Ton nom"}</strong>
                        <em>
                          {p.club || "Club à renseigner"} · {p.level}
                        </em>
                      </span>
                      <ChevronRight size={20} aria-hidden="true" />
                    </span>
                    <span className="home-profile-stats">
                      {[
                        [p.matches || "—", "Matchs"],
                        [p.goals || "—", "Buts"],
                        [p.assists || "—", "Passes d."],
                        [p.age || "—", "Âge"],
                        [p.height || "—", "Taille cm"],
                      ].map(([value, label]) => (
                        <span key={label}>
                          <b>{value}</b>
                          {label}
                        </span>
                      ))}
                    </span>
                    <span className="home-profile-season">Saison 2026 – 2027</span>
                  </button>
                  <AcademyCard />
                </aside>
              </div>
              <ClubCarousel
                items={now === null ? [] : weeklyClubs(clubs, user?.id ?? "visiteur", p, now)}
                ownedByClub={ownedByClub}
                profile={p}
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

          {view === "opportunities" && (
            <>
              <div className="page-heading has-switch">
                <div>
                  <h1>
                    {oppMode === "map" ? (
                      <>
                        Les <span className="title-accent">opportunités.</span>
                      </>
                    ) : (
                      "Les opportunités."
                    )}
                  </h1>
                  <p>
                    {oppMode === "map"
                      ? "Découvre les meilleures opportunités près de chez toi ou à l’international."
                      : "Un geste pour explorer. Une opportunité pour avancer."}
                  </p>
                </div>
                <div className="network-switch" role="group" aria-label="Affichage des opportunités">
                  <button aria-pressed={oppMode === "list"} onClick={() => setOppMode("list")}>
                    <GalleryHorizontalEnd size={18} aria-hidden="true" />
                    Liste
                  </button>
                  <button aria-pressed={oppMode === "map"} onClick={() => setOppMode("map")}>
                    <MapIcon size={18} aria-hidden="true" />
                    Carte
                  </button>
                </div>
                <button
                  className="button secondary"
                  data-count={state.favorites.length}
                  aria-label={`Mes favoris (${state.favorites.length})`}
                  onClick={goFavorites}
                >
                  <Bookmark size={17} />
                  {`Mes favoris (${state.favorites.length})`}
                </button>
              </div>
              {locked ? (
                <div className={`opp-locked${openOpps.length ? " has-back" : ""}`}>
                  {openOpps.length > 0 && (
                    // What waits behind the lock: the real page, out of reach and out of focus.
                    <div className="opp-locked-back" inert aria-hidden="true">
                      <OpportunityExplorer
                        mode={oppMode}
                        playerRegion={p.region}
                        items={openOpps}
                        now={now}
                        favorites={[]}
                        applications={[]}
                        onToggleFavorite={() => {}}
                        onOpen={() => {}}
                        onBuy={() => {}}
                        onFavorites={() => {}}
                      />
                    </div>
                  )}
                  <section className="opp-gate" aria-labelledby="opp-gate-title">
                    <span className="opp-gate-ring" style={{ "--progress": `${progress * 3.6}deg` } as React.CSSProperties}>
                      <strong>{progress} %</strong>
                    </span>
                    <h2 id="opp-gate-title">Complète ton profil pour ouvrir les opportunités.</h2>
                    <p>
                      {openOpps.length > 1 ? `${openOpps.length} opportunités t’attendent juste derrière. ` : ""}
                      Les clubs qui recrutent veulent savoir à qui ils ont affaire. Il te reste{" "}
                      {100 - progress} % de ton profil à remplir : dès qu’il est complet, elles s’ouvrent.
                    </p>
                    <button className="button primary" onClick={() => go("profile")}>
                      Compléter mon profil <ArrowRight size={17} aria-hidden="true" />
                    </button>
                  </section>
                </div>
              ) : openOpps.length ? (
                <OpportunityExplorer
                  mode={oppMode}
                  playerRegion={p.region}
                  items={openOpps}
                  now={now}
                  favorites={state.favorites}
                  applications={applications}
                  onToggleFavorite={(id) => dispatch({ type: "favorite", id })}
                  onOpen={openOpp}
                  onBuy={(id) => (signedIn ? apply(id) : openOpp(id))}
                  onFavorites={goFavorites}
                />
              ) : (
                <Empty
                  icon={<Bookmark />}
                  title="Aucune opportunité pour le moment."
                  text="De nouvelles opportunités seront proposées prochainement."
                  action="Explorer le réseau"
                  onAction={() => go("network")}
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
              profile={p}
              startOnAgents={agentsFirst}
            />
          )}

          {view === "profile" && (
            <>
              <div className="page-heading">
                <div>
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
                  {/* On a phone the side menu is hidden: its two doors live here. */}
                  <button
                    className="button secondary phone-entry"
                    onClick={() => setModal({ type: "plans" })}
                  >
                    <Sparkles size={16} />
                    {plan ? "Mon abonnement" : "Découvrir les offres"}
                  </button>
                  {account?.admin && (
                    <a className="button secondary phone-entry" href="/admin/">
                      <Settings2 size={16} />
                      Espace admin
                    </a>
                  )}
                </div>
              </div>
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
                  <small>Niveau d’activité NextMoov</small>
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
                    onExported={(ok) =>
                      notify(ok ? "Ta carte est prête à être partagée." : "La carte n’a pas pu être créée. Réessaie dans un instant.")
                    }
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
              <div id="favoris" className="journey-anchor">
                <SectionHeading title="Mes favoris" />
              </div>
              {locked ? (
                <Empty
                  icon={<Bookmark />}
                  title="Tes favoris t’attendent."
                  text="Complète ton profil pour ouvrir les opportunités et retrouver celles que tu as gardées."
                  action="Compléter mon profil"
                  onAction={() => go("profile")}
                />
              ) : favoriteOpps.length ? (
                <div className="opportunity-grid listing">{favoriteOpps.map(renderOpp)}</div>
              ) : (
                <Empty
                  icon={<Bookmark />}
                  title="Aucune opportunité enregistrée."
                  text="Enregistre une opportunité avec le marque-page pour la retrouver ici."
                  action="Explorer les opportunités"
                  onAction={() => go("opportunities")}
                />
              )}
            </>
          )}

          {view === "guides" && (
            <>
              <LockerRoom
                read={state.career.guidesRead}
                locked={rightsKnown && !lockerOpen}
                onOpen={(id) => setModal({ type: "guide", id })}
              />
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
              : modal.type === "welcome"
                ? "Bienvenue sur NextMoov"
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
                        : modal.type === "notifications"
                          ? "Notifications"
                          : modal.type === "help"
                              ? "À propos"
                              : "NextMoov"
          }
          onClose={() => setModal(null)}
          wide={modal.type === "onboarding" || modal.type === "opportunity"}
          className={modal.type === "plans" ? "offers-modal" : ""}
          locked={spending}
        >
          {modal.type === "welcome" && (
            <QuickStart
              firstName={p.firstName}
              onDone={(answers) => {
                // The profile takes what it has a place for; its finer choices come later.
                const profile = {
                  ...p,
                  level: answers.level,
                  goal: answers.goal,
                  position: positions.includes(answers.position) ? answers.position : p.position,
                };
                dispatch({ type: "profile", profile });
                void saveServerProfile(profile, answers);
                setModal(null);
                notify("C’est noté. Complète ton profil pour ouvrir les opportunités.");
              }}
            />
          )}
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
                  onLocker={() => go("guides")}
                  profile={p}
                  playerEmail={user?.email ?? undefined}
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
                    Tu explores le premier prototype interactif de NextMoov.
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
