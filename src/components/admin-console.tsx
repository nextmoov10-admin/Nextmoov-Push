"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  ChartNoAxesColumn,
  Eye,
  EyeOff,
  ImagePlus,
  LayoutDashboard,
  ListChecks,
  Plus,
  Radar,
  RotateCcw,
  Search,
  Shield,
  Table2,
  Target,
  TicketPercent,
  Users,
  Trash2,
  X,
} from "lucide-react";
import type { Club, Contact, Opportunity } from "@/lib/catalogue";
import type { ContentKind, Guide } from "@/lib/content";
import {
  cardColors,
  contactCharacters,
  opportunityTypes,
} from "@/lib/content-validate";
import {
  AdminError,
  adminItems,
  readAccount,
  readPrivate,
  readQueue,
  readRows,
  uploadImage,
  writeContent,
  type AdminItem,
  type AdminRow,
} from "@/lib/admin-client";
import { clubTier } from "@/lib/club-tiers";
import { guideCategories, positions, regions } from "@/lib/demo";
import { contactTiers } from "@/lib/network";
import { championships } from "@/lib/championships";
import { AdminDashboard, AdminEngine, AdminPlayers, AdminPromos } from "./admin-pilot";
import { AdminReview } from "./admin-review";
import { AdminTable } from "./admin-table";
import { AdminTraffic } from "./admin-traffic";

type ContentTab = "opportunity" | "club" | "guide";
type Tab = "dashboard" | "traffic" | "players" | "promos" | ContentTab | "review" | "table" | "engine";
type Editing =
  | {
      kind: "opportunity" | "club" | "guide";
      id?: string;
      /** Values a new form starts with, and the announcement they come from. */
      prefill?: Draft;
      offerId?: string;
    }
  | { kind: "contact"; id?: string; clubId: string };
type Draft = Record<string, string>;

const tabs: { id: Tab; label: string; add: string; group: string; icon: typeof Search }[] = [
  { id: "dashboard", label: "Tableau de bord", add: "", group: "Pilotage", icon: LayoutDashboard },
  { id: "traffic", label: "Trafic", add: "", group: "Pilotage", icon: ChartNoAxesColumn },
  { id: "players", label: "Joueurs", add: "", group: "Pilotage", icon: Users },
  { id: "promos", label: "Codes promo", add: "", group: "Pilotage", icon: TicketPercent },
  { id: "club", label: "Réseau", add: "Ajouter un club", group: "Contenu", icon: Shield },
  { id: "opportunity", label: "Opportunités", add: "Ajouter une opportunité", group: "Contenu", icon: Target },
  { id: "guide", label: "Vestiaire", add: "Ajouter un guide", group: "Contenu", icon: BookOpen },
  { id: "review", label: "À vérifier", add: "", group: "Recherche de contacts", icon: ListChecks },
  { id: "table", label: "Tableur", add: "", group: "Recherche de contacts", icon: Table2 },
  { id: "engine", label: "Moteur", add: "", group: "Recherche de contacts", icon: Radar },
];
const groups = [...new Set(tabs.map((t) => t.group))];
/** The sentence under the title says what the open tab is for. */
const tabIntro: Record<Tab, string> = {
  dashboard: "Les chiffres de NextMoov : revenus, abonnés, Moovs, activité. Mis à jour toutes les cinq minutes.",
  traffic: "Combien de personnes viennent sur le site, d’où elles arrivent et jusqu’où elles vont.",
  players: "Tous les comptes, leur offre, leur solde et leur activité. Tu peux offrir des Moovs à un joueur.",
  promos: "Les codes de réduction que les joueurs saisissent au moment de payer.",
  opportunity: "Ce que tu enregistres ici apparaît tout de suite dans l’app. Masquer retire un élément sans le perdre.",
  club: "Ce que tu enregistres ici apparaît tout de suite dans l’app. Masquer retire un élément sans le perdre.",
  guide: "Ce que tu enregistres ici apparaît tout de suite dans l’app. Masquer retire un élément sans le perdre.",
  review: "Ce que le moteur a trouvé et qui attend ta décision. Rien n’est publié sans validation.",
  table: "Les contacts en lignes, comme dans un tableur : réponds Oui ou Non à ce qui attend, corrige ce qui est publié. À utiliser sur ordinateur.",
  engine: "Le moteur qui cherche les contacts des clubs : son état, son rythme, ce qu’il vient de faire.",
};
const searchable: Tab[] = ["players", "opportunity", "club", "guide", "review", "table"];
const colorNames: Record<string, string> = {
  mint: "Vert",
  amber: "Orange",
  blue: "Bleu",
  violet: "Violet",
};
const stockImages = [
  { url: "/images/opportunity-trial.webp", label: "Essai" },
  { url: "/images/opportunity-camp.webp", label: "Stage" },
  { url: "/images/football-dusk.webp", label: "Terrain" },
];

const plain = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
// Dates are read and written in French time, wherever the admin's computer is.
const PARIS = "Europe/Paris";
const day = (iso: string) => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString("sv-SE", { timeZone: PARIS });
};
const longDay = (iso: string) =>
  new Date(iso).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: PARIS,
  });
/** 23:59 in Paris on the chosen day, as an ISO date. Empty when the day is not one. */
function endOfDayInParis(value: string) {
  const [y, m, d] = value.split("-").map(Number);
  const guess = Date.UTC(y, m - 1, d, 23, 59);
  if (!Number.isFinite(guess)) return "";
  // What Paris shows at that instant tells how far it is from UTC.
  const shown = new Date(new Date(guess).toLocaleString("en-US", { timeZone: PARIS })).getTime();
  const utc = new Date(new Date(guess).toLocaleString("en-US", { timeZone: "UTC" })).getTime();
  return new Date(guess - (shown - utc)).toISOString();
}

function Status({ line }: { line: AdminItem<unknown> }) {
  if (line.hidden) return <span className="adm-status is-off">Masqué</span>;
  if (line.added) return <span className="adm-status is-new">Ajouté</span>;
  if (line.edited) return <span className="adm-status is-new">Modifié</span>;
  return <span className="adm-status">En ligne</span>;
}

function Field({
  label,
  hint,
  wide,
  children,
}: {
  label: string;
  hint?: string;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <label className={`adm-field${wide ? " is-wide" : ""}`}>
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}

export function AdminConsole() {
  const [phase, setPhase] = useState<"loading" | "signed-out" | "forbidden" | "error" | "ready">(
    "loading",
  );
  const [rows, setRows] = useState<AdminRow[]>([]);
  const [tab, setTab] = useState<Tab>("dashboard");
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<Editing | null>(null);
  const [toast, setToast] = useState("");
  // Contacts the scraper found and nobody has checked yet; null until known.
  const [pending, setPending] = useState<number | null>(null);
  const [handledOffer, setHandledOffer] = useState<string | null>(null);

  const load = useCallback(async () => {
    setPhase("loading");
    try {
      const account = await readAccount();
      if (!account.admin) return setPhase("forbidden");
      setRows((await readRows()).rows);
      setPhase("ready");
      // The badge of « À vérifier », without holding the screen for it.
      readQueue()
        .then((queue) => setPending(queue.totals.pending))
        .catch(() => {});
    } catch (e) {
      const status = e instanceof AdminError ? e.status : 0;
      setPhase(status === 401 ? "signed-out" : status === 403 ? "forbidden" : "error");
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 5000);
    return () => clearTimeout(timer);
  }, [toast]);

  const opportunities = useMemo(() => adminItems<Opportunity>("opportunity", rows), [rows]);
  const clubs = useMemo(() => adminItems<Club>("club", rows), [rows]);
  const contacts = useMemo(() => adminItems<Contact>("contact", rows), [rows]);
  const guides = useMemo(() => adminItems<Guide>("guide", rows), [rows]);

  const words = plain(query).trim().split(/\s+/).filter(Boolean);
  const matches = (text: string) => words.every((w) => plain(text).includes(w));
  const done = (next: AdminRow[], message: string) => {
    setRows(next);
    setToast(message);
  };

  if (phase !== "ready")
    return (
      <main className="adm adm-gate">
        <img src="/images/brand-nextmoov.webp" alt="NextMoov" height={30} />
        {phase === "loading" && <p role="status">Chargement de l’administration…</p>}
        {phase === "signed-out" && (
          <>
            <h1>Connecte-toi pour continuer.</h1>
            <p>L’administration est réservée aux comptes de l’équipe.</p>
            <a className="adm-btn" href="/connexion/?mode=connexion">
              Se connecter
            </a>
          </>
        )}
        {phase === "forbidden" && (
          <>
            <h1>Accès réservé à l’équipe.</h1>
            <p>Ce compte n’est pas dans la liste des administrateurs.</p>
            <a className="adm-btn is-quiet" href="/app/">
              Retour à l’app
            </a>
          </>
        )}
        {phase === "error" && (
          <>
            <h1>L’administration ne répond pas.</h1>
            <p>Vérifie ta connexion, puis réessaie.</p>
            <button className="adm-btn" onClick={() => void load()}>
              Réessayer
            </button>
          </>
        )}
      </main>
    );

  const current = tabs.find((t) => t.id === tab)!;
  const countOf = (id: Tab) =>
    id === "opportunity" ? opportunities.length : id === "club" ? clubs.length : id === "guide" ? guides.length : id === "review" ? (pending ?? "…") : null;
  return (
    <div className="adm adm-shell">
      <aside className="adm-side">
        <a href="/app/" className="adm-brand" aria-label="Retour à l’app NextMoov">
          <img src="/images/brand-nextmoov.webp" alt="" height={30} />
          <span className="adm-kicker">Admin</span>
        </a>
        <nav className="adm-nav" role="tablist" aria-label="Rubriques de l’administration" aria-orientation="vertical">
          {groups.map((group) => (
            <div key={group} className="adm-nav-group" role="presentation">
              <p role="presentation">{group}</p>
              {tabs
                .filter((t) => t.group === group)
                .map((t) => {
                  const Icon = t.icon;
                  const count = countOf(t.id);
                  return (
                    <button
                      key={t.id}
                      role="tab"
                      aria-selected={tab === t.id}
                      className={tab === t.id ? "is-on" : ""}
                      onClick={() => {
                        setTab(t.id);
                        setQuery("");
                        window.scrollTo({ top: 0 });
                      }}
                    >
                      <Icon size={18} aria-hidden="true" />
                      <span>{t.label}</span>
                      {count !== null && <small>{count}</small>}
                    </button>
                  );
                })}
            </div>
          ))}
        </nav>
        <a className="adm-side-foot" href="/app/">
          <ArrowUpRight size={16} aria-hidden="true" />
          Voir l’app
        </a>
      </aside>

      <main className="adm-main">
        <header className="adm-head">
          <div>
            <h1>{current.label}</h1>
            <p>{tabIntro[tab]}</p>
          </div>
          {(searchable.includes(tab) || current.add) && (
            <div className="adm-bar">
              {searchable.includes(tab) && (
                <label className="adm-search">
                  <Search size={18} aria-hidden="true" />
                  <input
                    type="search"
                    placeholder="Rechercher…"
                    aria-label={`Rechercher dans ${current.label}`}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </label>
              )}
              {current.add && (
                <button className="adm-btn" onClick={() => setEditing({ kind: tab as ContentTab })}>
                  <Plus size={18} aria-hidden="true" />
                  {current.add}
                </button>
              )}
            </div>
          )}
        </header>

      {tab === "traffic" && <AdminTraffic />}
      {tab === "dashboard" && <AdminDashboard />}
      {tab === "players" && <AdminPlayers query={query} onToast={setToast} />}
      {tab === "promos" && <AdminPromos onToast={setToast} />}
      {tab === "engine" && <AdminEngine onToast={setToast} />}

      {tab === "opportunity" && (
        <List
          empty="Aucune opportunité ne correspond."
          lines={opportunities.filter(({ item: o }) =>
            matches(`${o.title} ${o.club} ${o.city} ${o.region} ${o.type}`),
          )}
          onOpen={(id) => setEditing({ kind: "opportunity", id })}
          render={(o) => ({
            image: o.image,
            title: o.title,
            detail: `${o.club} · ${o.city} · ${o.type}`,
            aside: `${o.cost} Moov${o.cost > 1 ? "s" : ""} · ${
              new Date(o.closesAt).getTime() < Date.now() ? "clôturée le" : "jusqu’au"
            } ${longDay(o.closesAt)}`,
          })}
        />
      )}
      {tab === "club" && (
        <List
          empty="Aucun club ne correspond."
          lines={clubs.filter(({ item: c }) => matches(`${c.name} ${c.city} ${c.region}`))}
          onOpen={(id) => setEditing({ kind: "club", id })}
          render={(c) => {
            const count = contacts.filter((l) => l.item.clubId === c.id && !l.hidden).length;
            return {
              image: c.logo,
              initials: c.initials,
              title: c.name,
              detail: [c.city, c.region, c.country].filter(Boolean).join(" · "),
              aside: `${count} contact${count > 1 ? "s" : ""}`,
            };
          }}
        />
      )}
      {tab === "guide" && (
        <List
          empty="Aucun guide ne correspond."
          lines={guides.filter(({ item: g }) => matches(`${g.title} ${g.tag} ${g.intro}`))}
          onOpen={(id) => setEditing({ kind: "guide", id })}
          render={(g) => ({
            title: g.title,
            detail: g.intro,
            aside: `${guideCategories.find((c) => c.id === g.category)?.label ?? ""} · ${g.duration}`,
          })}
        />
      )}

      {tab === "table" && (
        <AdminTable
          query={query}
          onToast={setToast}
          onChanged={() => {
            readRows()
              .then((next) => setRows(next.rows))
              .catch(() => {});
          }}
        />
      )}
      {tab === "review" && (
        <AdminReview
          query={query}
          onToast={(message) => {
            setToast(message);
            // A validated contact or a new logo changes the other tabs too.
            readRows()
              .then((next) => setRows(next.rows))
              .catch(() => {});
          }}
          onCount={setPending}
          handled={handledOffer}
          onOffer={(offer, club) =>
            setEditing({
              kind: "opportunity",
              offerId: offer.id,
              prefill: {
                title: offer.title.slice(0, 90),
                club: club.name.slice(0, 60),
                region: club.region,
                date: offer.date_text.slice(0, 30),
                description: offer.excerpt,
              },
            })
          }
        />
      )}

      {editing && (
        <Editor
          key={`${editing.kind}/${editing.id ?? "new"}`}
          editing={editing}
          lines={{ opportunities, clubs, contacts, guides }}
          onClose={() => setEditing(null)}
          onOpen={setEditing}
          onDone={(next, message) => {
            done(next, message);
            if (editing.kind !== "contact" && editing.offerId) setHandledOffer(editing.offerId);
          }}
        />
      )}
      </main>
      <p className="adm-toast" role="status" aria-live="polite" hidden={!toast}>
        {toast}
      </p>
    </div>
  );
}

function List<T extends { id: string }>({
  lines,
  render,
  onOpen,
  empty,
}: {
  lines: AdminItem<T>[];
  render: (item: T) => {
    image?: string;
    initials?: string;
    title: string;
    detail: string;
    aside: string;
  };
  onOpen: (id: string) => void;
  empty: string;
}) {
  const [shown, setShown] = useState(40);
  if (!lines.length) return <p className="adm-empty">{empty}</p>;
  return (
    <>
      <ul className="adm-list">
        {lines.slice(0, shown).map((line) => {
          const view = render(line.item);
          return (
            <li key={line.item.id}>
              <button className={line.hidden ? "is-off" : ""} onClick={() => onOpen(line.item.id)}>
                {(view.image || view.initials) && (
                  <span className="adm-thumb" aria-hidden="true">
                    {view.image ? <img src={view.image} alt="" loading="lazy" /> : view.initials}
                  </span>
                )}
                <span className="adm-line">
                  <strong>{view.title}</strong>
                  <span>{view.detail}</span>
                </span>
                <span className="adm-aside">{view.aside}</span>
                <Status line={line} />
              </button>
            </li>
          );
        })}
      </ul>
      {lines.length > shown && (
        <button className="adm-btn is-quiet adm-more" onClick={() => setShown((n) => n + 40)}>
          Afficher la suite ({lines.length - shown})
        </button>
      )}
    </>
  );
}

const blank: Record<ContentKind, Draft> = {
  opportunity: {
    title: "",
    club: "",
    type: opportunityTypes[0],
    region: "",
    city: "",
    country: "France",
    level: "",
    position: "",
    cost: "3",
    spots: "5",
    date: "",
    closes: "",
    image: stockImages[0].url,
    color: "mint",
    description: "",
    criteria: "",
  },
  club: { name: "", region: "", city: "", country: "France", categories: "", logo: "", tier: "", level: "", agency: "", players: "", championships: "" },
  contact: {
    role: "",
    character: "coach",
    tier: "classic",
    cost: "2",
    channel: "email",
    category: "",
    level: "",
    region: "",
    name: "",
    email: "",
    phone: "",
    source: "",
  },
  guide: {
    title: "",
    tag: "",
    category: guideCategories[0].id,
    duration: "4 min",
    color: "mint",
    intro: "",
    text: "",
  },
};

/** The form values of an existing item. */
function draftOf(kind: ContentKind, item: unknown): Draft {
  if (kind === "opportunity") {
    const o = item as Opportunity;
    return {
      ...blank.opportunity,
      title: o.title,
      club: o.club,
      type: o.type,
      region: o.region,
      city: o.city,
      country: o.country ?? "France",
      level: o.level,
      position: o.position,
      cost: String(o.cost),
      spots: String(o.spots),
      date: o.date,
      closes: day(o.closesAt),
      image: o.image,
      color: o.color,
      description: o.description,
      criteria: o.criteria.join("\n"),
    };
  }
  if (kind === "club") {
    const c = item as Club;
    return {
      name: c.name,
      region: c.region,
      city: c.city,
      country: c.country ?? "France",
      categories: (c.categories ?? []).join(", "),
      logo: c.logo ?? "",
      tier: clubTier(c) === "etranger" ? "" : clubTier(c),
      level: c.level ?? "",
      agency: c.kind === "agency" ? "1" : "",
      players: c.players ? String(c.players) : "",
      championships: (c.championships ?? []).join(","),
    };
  }
  if (kind === "contact") {
    const c = item as Contact;
    return {
      ...blank.contact,
      role: c.role,
      character: c.character,
      tier: c.tier,
      cost: String(c.cost || 2),
      channel: c.channel,
      category: c.category === "Toutes catégories" ? "" : c.category,
      level: c.level,
      region: c.region,
    };
  }
  const g = item as Guide;
  return {
    ...blank.guide,
    title: g.title,
    tag: g.tag,
    category: g.category,
    duration: g.duration,
    color: g.color,
    intro: g.intro,
  };
}

/** What the server expects, from the form values. */
function payloadOf(kind: ContentKind, d: Draft, clubId?: string) {
  if (kind === "opportunity")
    return {
      data: {
        title: d.title,
        club: d.club,
        type: d.type,
        region: d.region,
        city: d.city,
        country: d.country,
        level: d.level,
        position: d.position,
        cost: Number(d.cost),
        spots: Number(d.spots),
        date: d.date,
        // Applications close at the end of the chosen day.
        closesAt: endOfDayInParis(d.closes),
        image: d.image,
        color: d.color,
        description: d.description,
        criteria: d.criteria.split("\n"),
      },
    };
  if (kind === "club")
    return {
      data: {
        name: d.name,
        region: d.region,
        city: d.city,
        country: d.country,
        categories: d.categories.split(","),
        logo: d.logo,
        ...(d.agency
          ? { kind: "agency", players: d.players, championships: d.championships.split(",").filter(Boolean) }
          : { tier: d.tier, level: d.level }),
        ...(d.agency ? { categories: [] } : {}),
      },
    };
  if (kind === "contact")
    return {
      data: {
        clubId,
        role: d.role,
        character: d.character,
        tier: d.tier,
        cost: Number(d.cost),
        channel: d.channel,
        category: d.category,
        level: d.level,
        region: d.region,
      },
      secret: { name: d.name, email: d.email, phone: d.phone, source: d.source },
    };
  return {
    data: {
      title: d.title,
      tag: d.tag,
      category: d.category,
      duration: d.duration,
      color: d.color,
      intro: d.intro,
    },
    secret: { paragraphs: d.text.split(/\n\s*\n/) },
  };
}

const kindNames: Record<ContentKind, { one: string; saved: string }> = {
  opportunity: { one: "l’opportunité", saved: "Opportunité enregistrée" },
  club: { one: "le club", saved: "Club enregistré" },
  contact: { one: "le contact", saved: "Contact enregistré" },
  guide: { one: "le guide", saved: "Guide enregistré" },
};

function Editor({
  editing,
  lines,
  onClose,
  onOpen,
  onDone,
}: {
  editing: Editing;
  lines: {
    opportunities: AdminItem<Opportunity>[];
    clubs: AdminItem<Club>[];
    contacts: AdminItem<Contact>[];
    guides: AdminItem<Guide>[];
  };
  onClose: () => void;
  onOpen: (next: Editing) => void;
  onDone: (rows: AdminRow[], message: string) => void;
}) {
  const { kind, id } = editing;
  const pool = {
    opportunity: lines.opportunities,
    club: lines.clubs,
    contact: lines.contacts,
    guide: lines.guides,
  }[kind] as AdminItem<{ id: string }>[];
  const line = id ? pool.find((l) => l.item.id === id) : undefined;
  const club =
    editing.kind === "contact"
      ? lines.clubs.find((l) => l.item.id === editing.clubId)?.item
      : undefined;
  const [draft, setDraft] = useState<Draft>(() =>
    line
      ? draftOf(kind, line.item)
      : {
          ...blank[kind],
          ...(club ? { region: club.region } : {}),
          ...(editing.kind !== "contact" ? editing.prefill : {}),
        },
  );
  // Coordinates and guide text are fetched apart: they never sit in the lists.
  const needsPrivate = Boolean(id) && (kind === "contact" || kind === "guide");
  const [privateState, setPrivateState] = useState<"none" | "loading" | "ready" | "error">(
    needsPrivate ? "loading" : "none",
  );
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const set = (key: string) => (e: { target: { value: string } }) =>
    setDraft((d) => ({ ...d, [key]: e.target.value }));

  useEffect(() => {
    if (!needsPrivate || !id) return;
    let active = true;
    readPrivate<Record<string, unknown>>(kind as "contact" | "guide", id)
      .then((body) => {
        if (!active) return;
        setDraft((d) =>
          kind === "guide"
            ? { ...d, text: ((body.paragraphs as string[]) ?? []).join("\n\n") }
            : {
                ...d,
                name: String(body.name ?? ""),
                email: String(body.email ?? ""),
                phone: String(body.phone ?? ""),
                source: String(body.source ?? ""),
              },
        );
        setPrivateState("ready");
      })
      .catch(() => active && setPrivateState("error"));
    return () => {
      active = false;
    };
  }, [needsPrivate, kind, id]);

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    panel.current?.querySelector<HTMLElement>("input, select, textarea")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      before?.focus?.();
    };
  }, [onClose]);

  const run = async (
    action: "save" | "hide" | "show" | "delete",
    message: string,
    stay = false,
  ) => {
    setBusy(action);
    setError("");
    try {
      const payload =
        action === "save"
          ? payloadOf(kind, draft, editing.kind === "contact" ? editing.clubId : undefined)
          : {};
      // Private fields that could not be read are left as they are.
      if (privateState === "error") delete (payload as { secret?: unknown }).secret;
      const res = await writeContent({ action, kind, id, ...payload });
      onDone(res.rows, message);
      if (stay && kind === "club") onOpen({ kind: "club", id: res.id });
      else if (editing.kind === "contact") onOpen({ kind: "club", id: editing.clubId });
      else onClose();
    } catch (e) {
      setError(e instanceof AdminError ? e.message : "Une erreur est survenue. Réessaie.");
      setBusy("");
      setConfirming(false);
    }
  };

  const title = id
    ? `Modifier ${kindNames[kind].one}`
    : `Ajouter ${kindNames[kind].one.replace(/^l’|^le /, (m) => (m === "l’" ? "une " : "un "))}`;
  const clubContacts =
    kind === "club" && id ? lines.contacts.filter((l) => l.item.clubId === id) : [];
  const freeTier = draft.tier === "freemium";

  return (
    <div className="adm-sheet" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="adm-panel" role="dialog" aria-modal="true" aria-labelledby="adm-edit-title" ref={panel}>
        <header>
          {editing.kind === "contact" ? (
            <button
              className="adm-icon"
              aria-label="Retour au club"
              onClick={() => onOpen({ kind: "club", id: editing.clubId })}
            >
              <ArrowLeft size={20} />
            </button>
          ) : null}
          <div>
            <h2 id="adm-edit-title">{title}</h2>
            {club && <p>{club.name}</p>}
            {line && <Status line={line} />}
          </div>
          <button className="adm-icon" aria-label="Fermer" onClick={onClose}>
            <X size={20} />
          </button>
        </header>

        <form
          className="adm-form"
          onSubmit={(e) => {
            e.preventDefault();
            void run("save", `${kindNames[kind].saved}. Visible dans l’app.`, !id);
          }}
        >
          {kind === "opportunity" && (
            <>
              <Field label="Titre" wide>
                <input value={draft.title} onChange={set("title")} maxLength={90} required placeholder="Essai pour un milieu central" />
              </Field>
              <Field label="Club ou organisateur">
                <input value={draft.club} onChange={set("club")} maxLength={60} required />
              </Field>
              <Field label="Type">
                <select value={draft.type} onChange={set("type")}>
                  {opportunityTypes.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </Field>
              <Field label="Ville" hint="Place le point sur la carte.">
                <input value={draft.city} onChange={set("city")} maxLength={60} required />
              </Field>
              <Field label="Région">
                <input value={draft.region} onChange={set("region")} maxLength={60} required list="adm-regions" />
              </Field>
              <Field label="Pays">
                <input value={draft.country} onChange={set("country")} maxLength={40} />
              </Field>
              <Field label="Niveau">
                <input value={draft.level} onChange={set("level")} maxLength={40} required placeholder="Régional 1" />
              </Field>
              <Field label="Poste recherché">
                <input value={draft.position} onChange={set("position")} maxLength={40} required list="adm-positions" placeholder="Tous postes" />
              </Field>
              <Field label="Places">
                <input type="number" min={1} max={500} value={draft.spots} onChange={set("spots")} required />
              </Field>
              <Field label="Prix en Moovs" hint="Ce que coûte une candidature.">
                <input type="number" min={0} max={30} value={draft.cost} onChange={set("cost")} required />
              </Field>
              <Field label="Date affichée" hint="Texte libre : « 27 mars », « 3–4 avril », « Avril ».">
                <input value={draft.date} onChange={set("date")} maxLength={30} required />
              </Field>
              <Field label="Clôture des candidatures" hint="Dernier jour pour candidater.">
                <input type="date" value={draft.closes} onChange={set("closes")} required />
              </Field>
              <Field label="Description" wide>
                <textarea value={draft.description} onChange={set("description")} maxLength={900} rows={5} required />
              </Field>
              <Field label="Critères" hint="Un critère par ligne, 8 au maximum." wide>
                <textarea value={draft.criteria} onChange={set("criteria")} rows={4} placeholder={"18 à 23 ans\nMilieu central ou offensif"} />
              </Field>
              <ImageField
                label="Image"
                folder="opportunites"
                value={draft.image}
                choices={stockImages}
                onChange={(image) => setDraft((d) => ({ ...d, image }))}
                onError={setError}
              />
              <Field label="Couleur de la carte">
                <select value={draft.color} onChange={set("color")}>
                  {cardColors.map((c) => (
                    <option key={c} value={c}>
                      {colorNames[c]}
                    </option>
                  ))}
                </select>
              </Field>
            </>
          )}

          {kind === "club" && (
            <>
              <Field label="Type" hint="Une agence d’agents apparaît dans l’onglet Agents du Réseau, jamais parmi les clubs." wide>
                <select value={draft.agency} onChange={set("agency")}>
                  <option value="">Club</option>
                  <option value="1">Agence d’agents</option>
                </select>
              </Field>
              <Field label={draft.agency ? "Nom de l’agence" : "Nom du club"} wide>
                <input value={draft.name} onChange={set("name")} maxLength={80} required />
              </Field>
              <Field label="Ville">
                <input value={draft.city} onChange={set("city")} maxLength={60} />
              </Field>
              <Field label="Région">
                <input value={draft.region} onChange={set("region")} maxLength={60} required list="adm-regions" />
              </Field>
              <Field label="Pays">
                <input value={draft.country} onChange={set("country")} maxLength={40} />
              </Field>
              {draft.agency ? (
                <>
                  <Field label="Nombre de joueurs représentés" hint="Facultatif. Affiché sur la carte et la fiche de l’agence.">
                    <input type="number" min={0} max={5000} inputMode="numeric" value={draft.players} onChange={set("players")} />
                  </Field>
                  <fieldset className="adm-checks">
                    <legend>Championnats des joueurs représentés</legend>
                    {championships.map((c) => {
                      const picked = draft.championships.split(",").filter(Boolean);
                      return (
                        <label key={c.id}>
                          <input
                            type="checkbox"
                            checked={picked.includes(c.id)}
                            onChange={(e) =>
                              setDraft((d) => ({
                                ...d,
                                championships: (e.target.checked ? [...picked, c.id] : picked.filter((id) => id !== c.id)).join(","),
                              }))
                            }
                          />
                          {c.label}
                        </label>
                      );
                    })}
                  </fieldset>
                </>
              ) : (
                <>
                  <Field label="Niveau visé" hint="Le filtre Régional / National du site. Un club d’un autre pays est classé Étranger.">
                    <select value={draft.tier} onChange={set("tier")}>
                      <option value="regional">Régional</option>
                      <option value="national">National</option>
                    </select>
                  </Field>
                  <Field label="Niveau de l’équipe première" hint="Facultatif. Sert au score de compatibilité : « Régional 1 », « National 2 ».">
                    <input value={draft.level} onChange={set("level")} maxLength={40} placeholder="Régional 1" />
                  </Field>
                  <Field label="Catégories" hint="Séparées par des virgules : U15, U17, Seniors.">
                    <input value={draft.categories} onChange={set("categories")} />
                  </Field>
                </>
              )}
              <ImageField
                label="Logo"
                folder="clubs"
                value={draft.logo}
                optional
                onChange={(logo) => setDraft((d) => ({ ...d, logo }))}
                onError={setError}
              />
            </>
          )}

          {kind === "contact" && (
            <>
              <Field label="Fonction" hint="Visible avant achat : « Entraîneur U17 », « Recruteur »." wide>
                <input value={draft.role} onChange={set("role")} maxLength={80} required />
              </Field>
              <Field label="Type de contact">
                <select value={draft.character} onChange={set("character")}>
                  {contactCharacters.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Canal">
                <select value={draft.channel} onChange={set("channel")}>
                  <option value="email">E-mail</option>
                  <option value="phone">Téléphone</option>
                </select>
              </Field>
              <Field label="Niveau d’accès">
                <select value={draft.tier} onChange={set("tier")}>
                  {contactTiers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Prix en Moovs" hint="Dans l’app, tout contact coûte 1 Moov, quel que soit ce champ.">
                <input type="number" min={1} max={30} value={freeTier ? "0" : draft.cost} onChange={set("cost")} disabled={freeTier} required={!freeTier} />
              </Field>
              <Field label="Catégorie" hint="Vide : tout le club.">
                <input value={draft.category} onChange={set("category")} maxLength={40} placeholder="U17" />
              </Field>
              <Field label="Niveau">
                <input value={draft.level} onChange={set("level")} maxLength={40} placeholder="Régional 1" />
              </Field>
              <Field label="Région">
                <input value={draft.region} onChange={set("region")} maxLength={60} required list="adm-regions" />
              </Field>
              <fieldset className="adm-private">
                <legend>Coordonnées, montrées seulement au joueur qui débloque le contact</legend>
                {privateState === "loading" && <p role="status">Chargement des coordonnées…</p>}
                {privateState === "error" && (
                  <p className="adm-warn">
                    Les coordonnées n’ont pas pu être lues. Elles restent inchangées si tu enregistres.
                  </p>
                )}
                {(privateState === "none" || privateState === "ready") && (
                  <>
                    <Field label="Nom de la personne">
                      <input value={draft.name} onChange={set("name")} maxLength={120} autoComplete="off" />
                    </Field>
                    <Field label="E-mail">
                      <input type="email" value={draft.email} onChange={set("email")} maxLength={160} required={draft.channel === "email"} autoComplete="off" />
                    </Field>
                    <Field label="Téléphone">
                      <input type="tel" value={draft.phone} onChange={set("phone")} maxLength={40} required={draft.channel === "phone"} autoComplete="off" />
                    </Field>
                    <Field label="Source" hint="Page où cette coordonnée est publiée.">
                      <input value={draft.source} onChange={set("source")} maxLength={300} autoComplete="off" />
                    </Field>
                  </>
                )}
              </fieldset>
            </>
          )}

          {kind === "guide" && (
            <>
              <Field label="Titre" wide>
                <input value={draft.title} onChange={set("title")} maxLength={120} required />
              </Field>
              <Field label="Catégorie">
                <select value={draft.category} onChange={set("category")}>
                  {guideCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Étiquette" hint="Petit mot au-dessus du titre : « NUTRITION ».">
                <input value={draft.tag} onChange={set("tag")} maxLength={40} required />
              </Field>
              <Field label="Durée de lecture">
                <input value={draft.duration} onChange={set("duration")} maxLength={12} required placeholder="4 min" />
              </Field>
              <Field label="Couleur">
                <select value={draft.color} onChange={set("color")}>
                  {cardColors.map((c) => (
                    <option key={c} value={c}>
                      {colorNames[c]}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Accroche" hint="Visible par tous, avant l’ouverture du guide." wide>
                <textarea value={draft.intro} onChange={set("intro")} maxLength={220} rows={2} required />
              </Field>
              {privateState === "loading" && <p role="status" className="adm-wide">Chargement du texte…</p>}
              {privateState === "error" && (
                <p className="adm-warn adm-wide">
                  Le texte n’a pas pu être lu. Il reste inchangé si tu enregistres.
                </p>
              )}
              {(privateState === "none" || privateState === "ready") && (
                <Field
                  label="Texte du guide"
                  hint="Réservé aux offres Titulaire et International. Laisse une ligne vide entre deux paragraphes (12 au maximum)."
                  wide
                >
                  <textarea value={draft.text} onChange={set("text")} rows={14} required />
                </Field>
              )}
            </>
          )}

          {error && (
            <p className="adm-error adm-wide" role="alert">
              {error}
            </p>
          )}

          <div className="adm-actions adm-wide">
            <button className="adm-btn" type="submit" disabled={Boolean(busy) || privateState === "loading"}>
              {busy === "save" ? "Enregistrement…" : id ? "Enregistrer" : kind === "club" ? (draft.agency ? "Créer l’agence" : "Créer le club") : "Publier"}
            </button>
            {line && (
              <button
                type="button"
                className="adm-btn is-quiet"
                disabled={Boolean(busy)}
                onClick={() =>
                  void run(
                    line.hidden ? "show" : "hide",
                    line.hidden ? "Remis en ligne." : "Masqué : les joueurs ne le voient plus.",
                  )
                }
              >
                {line.hidden ? <Eye size={17} aria-hidden="true" /> : <EyeOff size={17} aria-hidden="true" />}
                {line.hidden ? "Remettre en ligne" : "Masquer"}
              </button>
            )}
            {line && (line.added || line.edited) && (
              <button
                type="button"
                className={`adm-btn is-quiet${confirming ? " is-danger" : ""}`}
                disabled={Boolean(busy)}
                onClick={() =>
                  confirming
                    ? void run("delete", line.added ? "Supprimé." : "Version d’origine rétablie.")
                    : setConfirming(true)
                }
              >
                {line.added ? <Trash2 size={17} aria-hidden="true" /> : <RotateCcw size={17} aria-hidden="true" />}
                {confirming
                  ? "Confirmer"
                  : line.added
                    ? "Supprimer"
                    : "Rétablir l’original"}
              </button>
            )}
          </div>
          {confirming && line?.added && (
            <p className="adm-warn adm-wide">
              {kind === "club"
                ? "Le club et les contacts que tu lui as ajoutés seront supprimés pour de bon."
                : "La suppression est définitive. Pour retirer sans perdre, utilise Masquer."}
            </p>
          )}
        </form>

        {kind === "club" && id && (
          <section className="adm-sub" aria-labelledby="adm-contacts-title">
            <header>
              <h3 id="adm-contacts-title">Contacts de ce club</h3>
              <button className="adm-btn is-small" onClick={() => onOpen({ kind: "contact", clubId: id })}>
                <Plus size={16} aria-hidden="true" />
                Ajouter un contact
              </button>
            </header>
            {clubContacts.length ? (
              <ul className="adm-list is-compact">
                {clubContacts.map((l) => (
                  <li key={l.item.id}>
                    <button
                      className={l.hidden ? "is-off" : ""}
                      onClick={() => onOpen({ kind: "contact", id: l.item.id, clubId: id })}
                    >
                      <span className="adm-line">
                        <strong>{l.item.role}</strong>
                        <span>
                          {l.item.channel === "phone" ? "Téléphone" : "E-mail"} ·{" "}
                          {contactTiers.find((t) => t.id === l.item.tier)?.label} ·{" "}
                          1 Moov
                        </span>
                      </span>
                      <Status line={l} />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="adm-empty">
                Aucun contact : ce club n’apparaît pas dans le Réseau tant qu’il n’en a pas.
              </p>
            )}
          </section>
        )}
        <datalist id="adm-regions">
          {regions.map((r) => (
            <option key={r} value={r} />
          ))}
        </datalist>
        <datalist id="adm-positions">
          {["Tous postes", "Gardien", "Défenseur", "Milieu", "Attaquant", ...positions].map((p) => (
            <option key={p} value={p} />
          ))}
        </datalist>
      </div>
    </div>
  );
}

function ImageField({
  label,
  folder,
  value,
  choices = [],
  optional,
  onChange,
  onError,
}: {
  label: string;
  folder: "opportunites" | "clubs";
  value: string;
  choices?: { url: string; label: string }[];
  optional?: boolean;
  onChange: (url: string) => void;
  onError: (message: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const custom = value && !choices.some((c) => c.url === value);
  return (
    <div className="adm-field is-wide adm-image">
      <span id={`adm-image-${folder}`}>{label}</span>
      <div role="group" aria-labelledby={`adm-image-${folder}`}>
        {choices.map((c) => (
          <button
            key={c.url}
            type="button"
            className={value === c.url ? "is-on" : ""}
            aria-pressed={value === c.url}
            onClick={() => onChange(c.url)}
          >
            <img src={c.url} alt="" />
            {c.label}
          </button>
        ))}
        {custom && (
          <button type="button" className="is-on" aria-pressed="true">
            <img src={value} alt="" />
            Ton image
          </button>
        )}
        <button type="button" className="adm-upload" disabled={busy} onClick={() => input.current?.click()}>
          <ImagePlus size={22} aria-hidden="true" />
          {busy ? "Envoi…" : custom ? "Changer" : "Importer"}
        </button>
        {optional && value && (
          <button type="button" className="adm-upload" onClick={() => onChange("")}>
            <X size={22} aria-hidden="true" />
            Retirer
          </button>
        )}
      </div>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        hidden
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          setBusy(true);
          onError("");
          try {
            onChange(await uploadImage(file, folder));
          } catch (err) {
            onError(err instanceof AdminError ? err.message : "L’image n’a pas pu être envoyée.");
          } finally {
            setBusy(false);
          }
        }}
      />
      <small>JPG, PNG ou WebP. L’image est allégée automatiquement.</small>
    </div>
  );
}
