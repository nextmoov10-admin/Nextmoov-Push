"use client";

// The piloting tabs of /admin: the dashboard, the players, the promotion codes and the
// search engine. Everything a founder needs without opening the server.
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Pause, Play, Plus, RefreshCw, Search, Telescope, X } from "lucide-react";
import {
  AdminError,
  giftMoves,
  writeTeam,
  readEngine,
  readPlayers,
  readPromos,
  readQueue,
  readStats,
  writeEngine,
  writePromo,
  type AdminStats,
  type EngineState,
  type PlayerRow,
  type PromoRow,
  type QueueClub,
} from "@/lib/admin-client";
import { formatPrice, plans, type PlanId } from "@/lib/plans";
import { scraperCountries } from "@/lib/scraper-countries";
import { SCRAPER_POSITIONS, SCRAPER_AGE_CATEGORIES } from "@/lib/scraper-config";

type Day = AdminStats["days"][number];
const whole = new Intl.NumberFormat("fr-FR");
const euros = (cents: number) =>
  new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: cents % 100 ? 2 : 0 }).format(
    cents / 100,
  );
const dateTime = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const dateOnly = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric" });
const message = (e: unknown) => (e instanceof AdminError ? e.message : "Le service ne répond pas. Réessaie dans un instant.");

/** « il y a 3 min », « il y a 2 j ». */
function ago(at: string | null) {
  if (!at) return "jamais";
  const minutes = Math.max(0, Math.round((Date.now() - new Date(at).getTime()) / 60_000));
  if (minutes < 1) return "à l’instant";
  if (minutes < 60) return `il y a ${minutes} min`;
  if (minutes < 60 * 24) return `il y a ${Math.round(minutes / 60)} h`;
  return `il y a ${Math.round(minutes / 1440)} j`;
}

function Loading({ error, retry }: { error: string; retry: () => void }) {
  return error ? (
    <div className="adm-empty" role="alert">
      <p>{error}</p>
      <button className="adm-btn is-quiet is-small" onClick={retry}>
        Réessayer
      </button>
    </div>
  ) : (
    <p className="adm-empty" role="status">
      Chargement…
    </p>
  );
}

/* ------------------------------------------------------------------ */
/* Dashboard                                                           */
/* ------------------------------------------------------------------ */

const spans = [
  { id: "7", label: "7 jours", days: 7, by: "day" },
  { id: "30", label: "30 jours", days: 30, by: "day" },
  { id: "90", label: "3 mois", days: 90, by: "week" },
  { id: "365", label: "12 mois", days: 365, by: "month" },
  { id: "730", label: "2 ans", days: 730, by: "month" },
] as const;
type Grain = "day" | "week" | "month";
const grains: { id: Grain; label: string }[] = [
  { id: "day", label: "Jour" },
  { id: "week", label: "Semaine" },
  { id: "month", label: "Mois" },
];

const sum = (days: Day[], pick: (d: Day) => number) => days.reduce((total, d) => total + pick(d), 0);

/** Days grouped by week (from Monday) or by month, with a label for the axis and the tooltip. */
function buckets(days: Day[], grain: Grain) {
  const groups = new Map<string, { key: string; label: string; days: Day[] }>();
  for (const d of days) {
    const date = new Date(`${d.day}T12:00:00Z`);
    let key = d.day;
    let label = date.toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });
    if (grain === "month") {
      key = d.day.slice(0, 7);
      label = date.toLocaleDateString("fr-FR", { month: "short", year: "2-digit", timeZone: "UTC" });
    } else if (grain === "week") {
      const monday = new Date(date);
      monday.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
      key = monday.toISOString().slice(0, 10);
      label = `sem. du ${monday.toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" })}`;
    }
    const group = groups.get(key) ?? { key, label, days: [] };
    group.days.push(d);
    groups.set(key, group);
  }
  return [...groups.values()];
}

/** One measure over time: thin bars on one axis, the value on hover or focus, the figures as a table for screen readers. */
function Bars({
  title,
  groups,
  pick,
  format,
}: {
  title: string;
  groups: ReturnType<typeof buckets>;
  pick: (d: Day) => number;
  format: (n: number) => string;
}) {
  const [on, setOn] = useState<number | null>(null);
  const values = groups.map((g) => sum(g.days, pick));
  const max = Math.max(1, ...values);
  const total = values.reduce((a, b) => a + b, 0);
  const shown = on ?? values.length - 1;
  // A label every few bars: never one on each.
  const step = Math.max(1, Math.ceil(groups.length / 6));
  return (
    <figure className="adm-chart">
      <figcaption>
        <strong>{title}</strong>
        <span>
          {on === null ? `${format(total)} sur la période` : `${groups[shown]?.label} : ${format(values[shown] ?? 0)}`}
        </span>
      </figcaption>
      <div className="adm-chart-plot" onMouseLeave={() => setOn(null)}>
        <span className="adm-chart-max" aria-hidden="true">
          {format(max)}
        </span>
        <div className="adm-chart-bars" aria-hidden="true">
          {groups.map((g, i) => (
            <button
              key={g.key}
              type="button"
              tabIndex={-1}
              className={on === i ? "is-on" : ""}
              onMouseEnter={() => setOn(i)}
              onFocus={() => setOn(i)}
              onClick={() => setOn(i)}
            >
              <i style={{ height: `${values[i] ? Math.max(2, (values[i] / max) * 100) : 0}%` }} />
            </button>
          ))}
        </div>
        <div className="adm-chart-axis" aria-hidden="true">
          {groups.map((g, i) => (
            <span key={g.key}>{i % step === 0 ? g.label.replace("sem. du ", "") : ""}</span>
          ))}
        </div>
      </div>
      <table className="adm-sr">
        <caption>{title}</caption>
        <tbody>
          {groups.map((g, i) => (
            <tr key={g.key}>
              <th scope="row">{g.label}</th>
              <td>{format(values[i])}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

/** A figure, what it measures, and how it moved against the period before. */
function Tile({ label, value, hint, was, now }: { label: string; value: string; hint?: ReactNode; was?: number; now?: number }) {
  let trend: ReactNode = null;
  if (was !== undefined && now !== undefined && (was > 0 || now > 0)) {
    const change = was === 0 ? null : Math.round(((now - was) / was) * 100);
    trend = (
      <em className={change === null || change >= 0 ? "is-up" : "is-down"}>
        {change === null ? "nouveau" : `${change > 0 ? "+" : ""}${change} %`}
        <span className="adm-sr"> par rapport à la période précédente</span>
      </em>
    );
  }
  return (
    <div className="adm-tile">
      <dt>{label}</dt>
      <dd>
        {value}
        {trend}
      </dd>
      {hint && <dd className="adm-tile-hint">{hint}</dd>}
    </div>
  );
}

function TopList({ title, rows, empty }: { title: string; rows: { id: string; label: string; n: number; club?: string }[]; empty: string }) {
  const max = Math.max(1, ...rows.map((r) => r.n));
  return (
    <section className="adm-top-list">
      <h3>{title}</h3>
      {rows.length ? (
        <ol>
          {rows.map((r) => (
            <li key={r.id}>
              <i style={{ width: `${(r.n / max) * 100}%` }} aria-hidden="true" />
              <span>
                {r.label}
                {r.club && <small> · {r.club}</small>}
              </span>
              <b>{whole.format(r.n)}</b>
            </li>
          ))}
        </ol>
      ) : (
        <p className="adm-note">{empty}</p>
      )}
    </section>
  );
}

export function AdminDashboard() {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [span, setSpan] = useState<(typeof spans)[number]["id"]>("30");
  const [grain, setGrain] = useState<Grain>("day");

  const load = useCallback(async (fresh = false) => {
    setBusy(true);
    setError("");
    try {
      setStats(await readStats(fresh));
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const chosen = spans.find((s) => s.id === span)!;
  const view = useMemo(() => {
    if (!stats) return null;
    const days = stats.days.slice(-chosen.days);
    const before = stats.days.slice(-2 * chosen.days, -chosen.days);
    return { days, before, groups: buckets(days, grain) };
  }, [stats, chosen.days, grain]);

  if (!stats || !view) return <Loading error={error} retry={() => void load()} />;
  const { days, before, groups } = view;
  const n = stats.now;
  const window = stats.windows[span];
  const net = (list: Day[]) => sum(list, (d) => d.revenueCents - d.refundCents);
  const spent = sum(days, (d) => d.movesSpent - d.movesRefunded);
  const spentBefore = sum(before, (d) => d.movesSpent - d.movesRefunded);
  const compare = before.length === days.length;
  const planLine = (Object.keys(plans) as PlanId[]).map((id) => `${n.byPlan[id]} ${plans[id].name}`).join(" · ");

  return (
    <div className="adm-dash">
      {stats.stripeMode === "test" && (
        <p className="adm-warn" role="note">
          Stripe est encore en mode test : les paiements d’essai de l’équipe ne sont pas comptés (revenus, abonnés,
          Moovs). Ces chiffres restent à zéro et commenceront avec le premier vrai paiement, dès que les clés réelles
          seront branchées. Comptes, clubs, contacts et moteur sont, eux, les vrais.
        </p>
      )}
      {stats.launch && (
        <p className="adm-note">
          Chiffres comptés depuis le lancement du {dateOnly.format(new Date(stats.launch))}, sans les comptes de l’équipe.
        </p>
      )}
      {!stats.stripeOk && (
        <p className="adm-error" role="alert">
          Stripe n’a pas répondu : les revenus et les abonnements par période manquent. Le reste est à jour.
        </p>
      )}

      <section aria-labelledby="dash-now">
        <div className="adm-dash-head">
          <h2 id="dash-now">Aujourd’hui</h2>
          <button className="adm-btn is-quiet is-small" disabled={busy} onClick={() => void load(true)}>
            <RefreshCw size={16} aria-hidden="true" />
            {busy ? "Mise à jour…" : `Mis à jour ${ago(stats.generatedAt)}`}
          </button>
        </div>
        <dl className="adm-tiles">
          <Tile
            label="Revenu mensuel récurrent"
            value={euros(n.mrrCents)}
            hint={`${whole.format(n.subscribers)} abonné${n.subscribers > 1 ? "s" : ""} · ${euros(n.mrrCents * 12)} sur un an à ce rythme`}
          />
          <Tile
            label="Abonnés"
            value={whole.format(n.subscribers)}
            hint={
              <>
                {planLine}
                {n.endingSoon > 0 && ` · ${n.endingSoon} résilié${n.endingSoon > 1 ? "s" : ""} en fin de période`}
                {n.pastDue > 0 && ` · ${n.pastDue} paiement${n.pastDue > 1 ? "s" : ""} refusé${n.pastDue > 1 ? "s" : ""}`}
              </>
            }
          />
          <Tile
            label="Comptes"
            value={whole.format(n.accounts)}
            hint={`${whole.format(n.active7)} actifs sur 7 jours · ${whole.format(n.active30)} sur 30 jours · ${
              n.accounts ? Math.round((n.subscribers / n.accounts) * 100) : 0
            } % abonnés`}
          />
          <Tile
            label="Moovs en circulation"
            value={whole.format(n.movesOutstanding)}
            hint={`non dépensés, chez ${whole.format(n.movesOutstandingPlayers)} joueur${n.movesOutstandingPlayers > 1 ? "s" : ""}`}
          />
        </dl>
        <ul className="adm-todo">
          <li className={n.findingsPending ? "is-due" : ""}>
            <b>{whole.format(n.findingsPending)}</b> contact{n.findingsPending > 1 ? "s" : ""} à vérifier
          </li>
          <li className={n.reportsPending ? "is-due" : ""}>
            <b>{whole.format(n.reportsPending)}</b> signalement{n.reportsPending > 1 ? "s" : ""} de joueurs
          </li>
          <li className={n.removalsPending ? "is-due" : ""}>
            <b>{whole.format(n.removalsPending)}</b> demande{n.removalsPending > 1 ? "s" : ""} de retrait
          </li>
          <li>
            <b>{whole.format(n.pendingOrders)}</b> commande{n.pendingOrders > 1 ? "s" : ""} commencée{n.pendingOrders > 1 ? "s" : ""} sans paiement
          </li>
          <li>
            <b>{whole.format(n.clubs)}</b> clubs · <b>{whole.format(n.contacts)}</b> contacts · <b>{whole.format(n.opportunities)}</b>{" "}
            opportunités en ligne
          </li>
        </ul>
      </section>

      <section aria-labelledby="dash-period">
        <div className="adm-dash-head">
          <h2 id="dash-period">Sur la période</h2>
          <div className="adm-seg" role="group" aria-label="Période">
            {spans.map((s) => (
              <button
                key={s.id}
                aria-pressed={span === s.id}
                onClick={() => {
                  setSpan(s.id);
                  setGrain(s.by);
                }}
              >
                {s.label}
              </button>
            ))}
          </div>
          <div className="adm-seg" role="group" aria-label="Regrouper par">
            {grains.map((g) => (
              <button key={g.id} aria-pressed={grain === g.id} onClick={() => setGrain(g.id)}>
                {g.label}
              </button>
            ))}
          </div>
        </div>
        <dl className="adm-tiles">
          <Tile
            label="Revenus encaissés"
            value={euros(net(days))}
            was={compare ? net(before) : undefined}
            now={net(days)}
            hint={`${euros(sum(days, (d) => d.subscriptionCents))} d’abonnements · ${euros(sum(days, (d) => d.packCents))} de recharges${
              sum(days, (d) => d.refundCents) ? ` · ${euros(sum(days, (d) => d.refundCents))} remboursés` : ""
            }`}
          />
          <Tile
            label="Nouveaux comptes"
            value={whole.format(sum(days, (d) => d.signups))}
            was={compare ? sum(before, (d) => d.signups) : undefined}
            now={sum(days, (d) => d.signups)}
          />
          <Tile
            label="Nouveaux abonnements"
            value={whole.format(sum(days, (d) => d.newSubscriptions))}
            was={compare ? sum(before, (d) => d.newSubscriptions) : undefined}
            now={sum(days, (d) => d.newSubscriptions)}
            hint={`${whole.format(sum(days, (d) => d.endedSubscriptions))} terminé${sum(days, (d) => d.endedSubscriptions) > 1 ? "s" : ""} sur la période`}
          />
          <Tile
            label="Moovs dépensés"
            value={whole.format(spent)}
            was={compare ? spentBefore : undefined}
            now={spent}
            hint={`${whole.format(sum(days, (d) => d.unlocks))} contacts débloqués · ${whole.format(sum(days, (d) => d.applications))} candidatures`}
          />
          <Tile
            label="Moyenne de Moovs dépensés"
            value={window?.spenders ? (window.spent / window.spenders).toLocaleString("fr-FR", { maximumFractionDigits: 1 }) : "—"}
            hint={
              window?.spenders
                ? `par joueur qui a dépensé (${whole.format(window.spenders)} joueur${window.spenders > 1 ? "s" : ""})`
                : "personne n’a dépensé de Moov sur la période"
            }
          />
          <Tile
            label="Moovs distribués"
            value={whole.format(sum(days, (d) => d.movesAllowed + d.movesBought + d.movesGiven))}
            hint={`${whole.format(sum(days, (d) => d.movesAllowed))} par les abonnements · ${whole.format(sum(days, (d) => d.movesBought))} achetés · ${whole.format(
              sum(days, (d) => d.movesGiven),
            )} offerts`}
          />
          <Tile
            label="Panier moyen"
            value={sum(days, (d) => d.payments) ? euros(Math.round(sum(days, (d) => d.revenueCents) / sum(days, (d) => d.payments))) : "—"}
            hint={`${whole.format(sum(days, (d) => d.payments))} paiement${sum(days, (d) => d.payments) > 1 ? "s" : ""}`}
          />
          <Tile
            label="Moovs remboursés"
            value={whole.format(sum(days, (d) => d.movesRefunded))}
            hint="contacts signalés ou retirés, candidatures annulées"
          />
        </dl>
        <div className="adm-charts">
          <Bars title="Revenus encaissés" groups={groups} pick={(d) => d.revenueCents - d.refundCents} format={euros} />
          <Bars title="Nouveaux comptes" groups={groups} pick={(d) => d.signups} format={(v) => whole.format(v)} />
          <Bars title="Nouveaux abonnements" groups={groups} pick={(d) => d.newSubscriptions} format={(v) => whole.format(v)} />
          <Bars title="Moovs dépensés" groups={groups} pick={(d) => d.movesSpent - d.movesRefunded} format={(v) => whole.format(v)} />
        </div>
      </section>

      <section aria-labelledby="dash-ever">
        <div className="adm-dash-head">
          <h2 id="dash-ever">Depuis le début</h2>
        </div>
        <dl className="adm-tiles">
          <Tile
            label="Revenus encaissés"
            value={euros(stats.ever.revenueCents - stats.ever.refundCents)}
            hint={`sur les deux dernières années · ${whole.format(stats.ever.payingPlayers)} client${stats.ever.payingPlayers > 1 ? "s" : ""} payant${stats.ever.payingPlayers > 1 ? "s" : ""}`}
          />
          <Tile
            label="Revenu par client payant"
            value={stats.ever.payingPlayers ? euros(Math.round((stats.ever.revenueCents - stats.ever.refundCents) / stats.ever.payingPlayers)) : "—"}
          />
          <Tile
            label="Comptes devenus payants"
            value={n.accounts ? `${Math.round((stats.ever.payingPlayers / n.accounts) * 100)} %` : "—"}
            hint={`${whole.format(stats.ever.payingPlayers)} sur ${whole.format(n.accounts)} comptes`}
          />
          <Tile
            label="Moovs dépensés"
            value={whole.format(stats.ever.movesSpent)}
            hint={`sur ${whole.format(stats.ever.movesCredited)} distribués · ${whole.format(stats.ever.unlocks)} contacts · ${whole.format(stats.ever.applications)} candidatures`}
          />
          <Tile
            label="Contacts signalés"
            value={whole.format(stats.ever.reports)}
            hint={
              stats.ever.unlocks
                ? `${((stats.ever.reports / stats.ever.unlocks) * 100).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} % des contacts débloqués · ${whole.format(stats.ever.refundedReports)} remboursé${stats.ever.refundedReports > 1 ? "s" : ""}`
                : "aucun contact débloqué pour l’instant"
            }
          />
          <Tile label="Profils remplis" value={whole.format(n.profiles)} hint={`sur ${whole.format(n.accounts)} comptes`} />
        </dl>
        <div className="adm-tops">
          <TopList title="Contacts les plus débloqués" rows={stats.top.contacts} empty="Aucun contact débloqué pour l’instant." />
          <TopList title="Clubs les plus demandés" rows={stats.top.clubs} empty="Aucun club demandé pour l’instant." />
          <TopList title="Opportunités les plus demandées" rows={stats.top.opportunities} empty="Aucune candidature pour l’instant." />
        </div>
      </section>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Players                                                             */
/* ------------------------------------------------------------------ */

const playerFilters = [
  { id: "all", label: "Tous" },
  { id: "subscribed", label: "Abonnés" },
  { id: "free", label: "Sans abonnement" },
  { id: "late", label: "Paiement refusé" },
  { id: "quiet", label: "Inactifs 30 j" },
  { id: "team", label: "Équipe" },
] as const;

export function AdminPlayers({ query, onToast }: { query: string; onToast: (message: string) => void }) {
  const [players, setPlayers] = useState<PlayerRow[] | null>(null);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<(typeof playerFilters)[number]["id"]>("all");
  const [shown, setShown] = useState(50);
  const [gift, setGift] = useState<PlayerRow | null>(null);
  const [owner, setOwner] = useState(false);
  const [busy, setBusy] = useState("");

  const load = useCallback(async (fresh = false) => {
    setError("");
    try {
      const read = await readPlayers(fresh);
      setPlayers(read.players);
      setOwner(Boolean(read.owner));
    } catch (e) {
      setError(message(e));
    }
  }, []);
  const team = async (action: "grant" | "revoke" | "delete", p: PlayerRow) => {
    if (
      action === "delete" &&
      !window.confirm(
        `Supprimer définitivement le compte ${p.email} ?\n\nSon profil, ses Moovs et ses contacts débloqués sont effacés, et son abonnement est arrêté tout de suite. C’est irréversible.`,
      )
    )
      return;
    setBusy(p.id);
    try {
      await writeTeam(action, p.id);
      onToast(
        action === "grant"
          ? `${p.email} a maintenant accès à l’administration.`
          : action === "revoke"
            ? `${p.email} n’a plus accès à l’administration.`
            : `Le compte ${p.email} est supprimé.`,
      );
      await load(true);
    } catch (e) {
      onToast(message(e));
    } finally {
      setBusy("");
    }
  };
  useEffect(() => {
    void load();
  }, [load]);

  if (!players) return <Loading error={error} retry={() => void load()} />;
  const word = query.trim().toLowerCase();
  const monthAgo = Date.now() - 30 * 86_400_000;
  const list = players.filter(
    (p) =>
      (!word || p.email.toLowerCase().includes(word)) &&
      (filter === "all" ||
        (filter === "subscribed" && p.plan) ||
        (filter === "free" && !p.plan) ||
        (filter === "late" && p.status === "past_due") ||
        (filter === "quiet" && (!p.lastSignInAt || new Date(p.lastSignInAt).getTime() < monthAgo)) ||
        (filter === "team" && p.role)),
  );
  return (
    <div className="adm-players">
      <div className="adm-dash-head">
        <div className="adm-seg" role="group" aria-label="Filtrer les joueurs">
          {playerFilters.map((f) => (
            <button
              key={f.id}
              aria-pressed={filter === f.id}
              onClick={() => {
                setFilter(f.id);
                setShown(50);
              }}
            >
              {f.label}
            </button>
          ))}
        </div>
        <span className="adm-note">
          {whole.format(list.length)} compte{list.length > 1 ? "s" : ""}
        </span>
      </div>
      {list.length === 0 ? (
        <p className="adm-empty">Aucun compte ne correspond.</p>
      ) : (
        <div className="adm-table-wrap" tabIndex={0} role="region" aria-label="Liste des joueurs, défilement horizontal possible">
          <table className="adm-table">
            <thead>
              <tr>
                <th scope="col">Compte</th>
                <th scope="col">Offre</th>
                <th scope="col" className="is-num">
                  Solde
                </th>
                <th scope="col" className="is-num">
                  Dépensés
                </th>
                <th scope="col" className="is-num">
                  Contacts
                </th>
                <th scope="col">Dernière visite</th>
                <th scope="col">
                  <span className="adm-sr">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {list.slice(0, shown).map((p) => (
                <tr key={p.id}>
                  <th scope="row">
                    {p.email || "Sans adresse"}
                    {p.role && <span className="adm-status is-new adm-role">{p.role === "owner" ? "Propriétaire" : "Admin"}</span>}
                    <small>
                      Inscrit le {dateOnly.format(new Date(p.createdAt))}
                      {p.hasProfile ? " · profil rempli" : ""}
                      {p.confirmed ? "" : " · adresse non confirmée"}
                    </small>
                  </th>
                  <td>
                    {p.plan ? (
                      <span className={`adm-status${p.status === "past_due" ? " is-off" : " is-new"}`}>{plans[p.plan].name}</span>
                    ) : (
                      <span className="adm-status">Sans abonnement</span>
                    )}
                    {p.plan && (
                      <small>
                        {p.status === "past_due"
                          ? "Paiement refusé"
                          : p.periodEnd
                            ? `${p.cancelAtPeriodEnd ? "Fin" : "Renouvellement"} le ${dateOnly.format(new Date(p.periodEnd))}`
                            : ""}
                      </small>
                    )}
                  </td>
                  <td className="is-num">{whole.format(p.balance)}</td>
                  <td className="is-num">{whole.format(p.spent)}</td>
                  <td className="is-num">
                    {whole.format(p.unlocked)}
                    {p.applications > 0 && <small>+ {p.applications} cand.</small>}
                  </td>
                  <td>{ago(p.lastSignInAt)}</td>
                  <td>
                    <div className="adm-row-actions">
                      <button className="adm-btn is-quiet is-small" onClick={() => setGift(p)}>
                        Offrir des Moovs
                      </button>
                      {owner && p.role !== "owner" && (
                        <>
                          <button
                            className="adm-btn is-quiet is-small"
                            disabled={busy === p.id || (!p.role && !p.confirmed)}
                            title={!p.role && !p.confirmed ? "Ce compte doit d’abord confirmer son adresse e-mail." : undefined}
                            onClick={() => void team(p.role ? "revoke" : "grant", p)}
                          >
                            {p.role ? "Retirer l’accès admin" : "Donner l’accès admin"}
                          </button>
                          <button
                            className="adm-btn is-danger is-small"
                            disabled={busy === p.id}
                            aria-label={`Supprimer le compte ${p.email}`}
                            onClick={() => void team("delete", p)}
                          >
                            Supprimer
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {list.length > shown && (
        <button className="adm-btn is-quiet adm-more" onClick={() => setShown(shown + 100)}>
          Afficher la suite ({whole.format(list.length - shown)})
        </button>
      )}
      {gift && (
        <GiftSheet
          player={gift}
          onClose={() => setGift(null)}
          onDone={(moves) => {
            setGift(null);
            onToast(`${moves} Moov${moves > 1 ? "s" : ""} offert${moves > 1 ? "s" : ""} à ${gift.email}.`);
            void load(true);
          }}
        />
      )}
    </div>
  );
}

function GiftSheet({ player, onClose, onDone }: { player: PlayerRow; onClose: () => void; onDone: (moves: number) => void }) {
  const [moves, setMoves] = useState("5");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const close = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [onClose]);
  const amount = Number(moves);
  const valid = Number.isInteger(amount) && amount >= 1 && amount <= 200;
  return (
    <div className="adm-sheet" role="dialog" aria-modal="true" aria-labelledby="gift-title">
      <form
        className="adm-panel is-narrow"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!valid || busy) return;
          setBusy(true);
          setError("");
          try {
            await giftMoves(player.id, amount, reason);
            onDone(amount);
          } catch (err) {
            setError(message(err));
            setBusy(false);
          }
        }}
      >
        <header>
          <h2 id="gift-title">Offrir des Moovs</h2>
          <button type="button" className="adm-icon" aria-label="Fermer" onClick={onClose}>
            <X size={20} aria-hidden="true" />
          </button>
        </header>
        <div className="adm-form">
          <p className="adm-note">
            À <strong>{player.email}</strong>, qui a aujourd’hui {whole.format(player.balance)} Moov{player.balance > 1 ? "s" : ""}. Les Moovs
            offerts apparaissent dans son portefeuille, avec la mention « Offert par NextMoov ».
          </p>
          <label className="adm-field">
            <span>Nombre de Moovs</span>
            <input className="adm-input" type="number" min={1} max={200} required autoFocus value={moves} onChange={(e) => setMoves(e.target.value)} />
          </label>
          <label className="adm-field">
            <span>Raison, visible par le joueur (facultatif)</span>
            <input
              className="adm-input"
              maxLength={80}
              placeholder="Par exemple : geste après un contact injoignable"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
          {error && (
            <p className="adm-error" role="alert">
              {error}
            </p>
          )}
        </div>
        <div className="adm-actions">
          <button type="button" className="adm-btn is-quiet" onClick={onClose}>
            Annuler
          </button>
          <button className="adm-btn" disabled={!valid || busy}>
            {busy ? "Un instant…" : `Offrir ${valid ? amount : ""} Moov${amount > 1 ? "s" : ""}`}
          </button>
        </div>
      </form>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Promotion codes                                                     */
/* ------------------------------------------------------------------ */

function promoLabel(p: PromoRow) {
  const off = p.percentOff !== null ? `−${p.percentOff} %` : p.amountOffCents !== null ? `−${euros(p.amountOffCents)}` : "";
  const on =
    p.duration === "forever" ? "sur tous les paiements" : p.duration === "repeating" ? `pendant ${p.months} mois` : "sur le premier paiement";
  return `${off} ${on}`;
}

export function AdminPromos({ onToast }: { onToast: (message: string) => void }) {
  const [promos, setPromos] = useState<PromoRow[] | null>(null);
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      setPromos((await readPromos()).promos);
    } catch (e) {
      setError(message(e));
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  if (!promos) return <Loading error={error} retry={() => void load()} />;
  const toggle = async (p: PromoRow) => {
    setBusy(p.id);
    try {
      const { promo } = await writePromo({ action: p.active ? "stop" : "resume", id: p.id });
      setPromos(promos.map((x) => (x.id === promo.id ? promo : x)));
      onToast(promo.active ? `Le code ${promo.code} fonctionne à nouveau.` : `Le code ${promo.code} est arrêté.`);
    } catch (e) {
      onToast(message(e));
    } finally {
      setBusy("");
    }
  };
  return (
    <div className="adm-promos">
      <div className="adm-dash-head">
        <p className="adm-note">
          Le joueur saisit son code sur la page de paiement, dans « Ajouter un code promotionnel ». Un code vaut pour les
          abonnements comme pour les recharges.
        </p>
        <button className="adm-btn" onClick={() => setCreating(true)}>
          <Plus size={18} aria-hidden="true" />
          Créer un code
        </button>
      </div>
      {promos.length === 0 ? (
        <p className="adm-empty">Aucun code promo pour l’instant.</p>
      ) : (
        <div className="adm-table-wrap" tabIndex={0} role="region" aria-label="Codes promo, défilement horizontal possible">
          <table className="adm-table">
            <thead>
              <tr>
                <th scope="col">Code</th>
                <th scope="col">Réduction</th>
                <th scope="col" className="is-num">
                  Utilisations
                </th>
                <th scope="col">Fin</th>
                <th scope="col">État</th>
                <th scope="col">
                  <span className="adm-sr">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {promos.map((p) => (
                <tr key={p.id}>
                  <th scope="row">
                    <code>{p.code}</code>
                    <small>
                      Créé le {dateOnly.format(new Date(p.createdAt))}
                      {p.firstPurchaseOnly ? " · premier achat seulement" : ""}
                    </small>
                  </th>
                  <td>{promoLabel(p)}</td>
                  <td className="is-num">
                    {whole.format(p.used)}
                    {p.max !== null && <small>sur {whole.format(p.max)}</small>}
                  </td>
                  <td>{p.expiresAt ? dateOnly.format(new Date(p.expiresAt)) : "Sans limite"}</td>
                  <td>
                    <span className={`adm-status${p.active ? " is-new" : " is-off"}`}>{p.active ? "Actif" : "Arrêté"}</span>
                  </td>
                  <td>
                    <button className="adm-btn is-quiet is-small" disabled={busy === p.id} onClick={() => void toggle(p)}>
                      {busy === p.id ? "Un instant…" : p.active ? "Arrêter" : "Réactiver"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {creating && (
        <PromoSheet
          onClose={() => setCreating(false)}
          onDone={(promo) => {
            setCreating(false);
            setPromos([promo, ...promos]);
            onToast(`Le code ${promo.code} est prêt.`);
          }}
        />
      )}
    </div>
  );
}

function PromoSheet({ onClose, onDone }: { onClose: () => void; onDone: (promo: PromoRow) => void }) {
  const [code, setCode] = useState("");
  const [kind, setKind] = useState<"percent" | "amount">("percent");
  const [value, setValue] = useState("20");
  const [duration, setDuration] = useState<"once" | "repeating" | "forever">("once");
  const [months, setMonths] = useState("3");
  const [max, setMax] = useState("");
  const [expires, setExpires] = useState("");
  const [first, setFirst] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const close = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [onClose]);
  const amount = Number(value.replace(",", "."));
  // What the code does to the price of each offer, so nobody gives away more than meant.
  const preview = (Object.keys(plans) as PlanId[]).map((id) => {
    const price = plans[id].priceCents;
    const after = kind === "percent" ? Math.round(price * (1 - amount / 100)) : Math.max(0, price - Math.round(amount * 100));
    return `${plans[id].name} ${formatPrice(Number.isFinite(after) ? Math.max(0, after) : price)}`;
  });
  return (
    <div className="adm-sheet" role="dialog" aria-modal="true" aria-labelledby="promo-title">
      <form
        className="adm-panel is-narrow"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          setBusy(true);
          setError("");
          try {
            const { promo } = await writePromo({
              action: "create",
              code,
              kind,
              value: amount,
              duration,
              ...(duration === "repeating" ? { months: Number(months) } : {}),
              max: max ? Number(max) : null,
              ...(expires ? { expires } : {}),
              firstPurchaseOnly: first,
            });
            onDone(promo);
          } catch (err) {
            setError(message(err));
            setBusy(false);
          }
        }}
      >
        <header>
          <h2 id="promo-title">Créer un code promo</h2>
          <button type="button" className="adm-icon" aria-label="Fermer" onClick={onClose}>
            <X size={20} aria-hidden="true" />
          </button>
        </header>
        <div className="adm-form">
          <label className="adm-field">
            <span>Code</span>
            <input
              className="adm-input"
              required
              autoFocus
              minLength={4}
              maxLength={20}
              pattern="[A-Za-z0-9]{4,20}"
              placeholder="RENTREE20"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
            />
            <small>4 à 20 lettres ou chiffres. Le code ne peut plus être modifié une fois créé.</small>
          </label>
          <div className="adm-pair">
            <label className="adm-field">
              <span>Type de réduction</span>
              <select className="adm-input" value={kind} onChange={(e) => setKind(e.target.value as "percent" | "amount")}>
                <option value="percent">Pourcentage</option>
                <option value="amount">Montant en euros</option>
              </select>
            </label>
            <label className="adm-field">
              <span>{kind === "percent" ? "Pourcentage" : "Montant (€)"}</span>
              <input className="adm-input" required inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} />
            </label>
          </div>
          <div className="adm-pair">
            <label className="adm-field">
              <span>S’applique</span>
              <select className="adm-input" value={duration} onChange={(e) => setDuration(e.target.value as typeof duration)}>
                <option value="once">Au premier paiement</option>
                <option value="repeating">Pendant plusieurs mois</option>
                <option value="forever">À tous les paiements</option>
              </select>
            </label>
            {duration === "repeating" && (
              <label className="adm-field">
                <span>Nombre de mois</span>
                <input className="adm-input" type="number" min={1} max={24} required value={months} onChange={(e) => setMonths(e.target.value)} />
              </label>
            )}
          </div>
          <div className="adm-pair">
            <label className="adm-field">
              <span>Nombre d’utilisations (facultatif)</span>
              <input className="adm-input" type="number" min={1} placeholder="Illimité" value={max} onChange={(e) => setMax(e.target.value)} />
            </label>
            <label className="adm-field">
              <span>Dernier jour (facultatif)</span>
              <input className="adm-input" type="date" value={expires} onChange={(e) => setExpires(e.target.value)} />
            </label>
          </div>
          <label className="adm-check">
            <input type="checkbox" checked={first} onChange={(e) => setFirst(e.target.checked)} />
            Réservé aux joueurs qui n’ont encore jamais payé
          </label>
          {Number.isFinite(amount) && amount > 0 && (
            <p className="adm-note">Avec ce code : {preview.join(" · ")} le mois concerné.</p>
          )}
          {error && (
            <p className="adm-error" role="alert">
              {error}
            </p>
          )}
        </div>
        <div className="adm-actions">
          <button type="button" className="adm-btn is-quiet" onClick={onClose}>
            Annuler
          </button>
          <button className="adm-btn" disabled={busy || code.length < 4}>
            {busy ? "Un instant…" : "Créer le code"}
          </button>
        </div>
      </form>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Search engine                                                       */
/* ------------------------------------------------------------------ */

const siteStatus: Record<string, string> = {
  queued: "En attente de visite",
  ok: "Contacts trouvés",
  empty: "Rien trouvé",
  blocked: "Refuse les robots",
  error: "En erreur",
  listed: "Sans site",
};
const paces = [
  { seconds: 8, label: "Rapide", hint: "8 s entre deux sites" },
  { seconds: 15, label: "Normal", hint: "15 s" },
  { seconds: 45, label: "Lent", hint: "45 s" },
  { seconds: 120, label: "Très lent", hint: "2 min" },
];

export function AdminEngine({ onToast }: { onToast: (message: string) => void }) {
  const [engine, setEngine] = useState<EngineState | null>(null);
  const [clubs, setClubs] = useState<QueueClub[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [search, setSearch] = useState("");
  const [budget, setBudget] = useState("");

  const load = useCallback(async () => {
    try {
      const state = await readEngine();
      setBudget((current) => (current === "" ? String(state.control.aiDailyUsd) : current));
      setEngine(state);
      setError("");
    } catch (e) {
      setError(message(e));
    }
  }, []);
  useEffect(() => {
    void load();
    // The list of sites is heavy and changes slowly: read once. The state is read every twenty seconds.
    readQueue()
      .then((queue) => setClubs(queue.clubs))
      .catch(() => {});
    const timer = setInterval(() => void load(), 20_000);
    return () => clearInterval(timer);
  }, [load]);

  if (!engine) return <Loading error={error} retry={() => void load()} />;
  const { control, beat } = engine;
  const act = async (name: string, body: Parameters<typeof writeEngine>[0], done: string) => {
    setBusy(name);
    try {
      const { control: next } = await writeEngine(body);
      setEngine({ ...engine, control: next });
      onToast(done);
    } catch (e) {
      onToast(message(e));
    } finally {
      setBusy("");
    }
  };
  // The engine speaks at every site and every minute when idle: ten minutes of silence is a problem.
  const silent = !beat || Date.now() - new Date(beat.at).getTime() > 10 * 60_000;
  const blocked = beat?.ai?.blocked;
  const scrappingStopped = !control.scraping;
  const aiStopped = !control.readingAi;
  const state = scrappingStopped && aiStopped
    ? { tone: "is-paused", title: "Arrêté", text: "Le moteur est arrêté : scraping OFF, lecture IA OFF." }
    : scrappingStopped
      ? { tone: "is-paused", title: "Scraping arrêté", text: "Le moteur n’explore plus de sites, mais analyse les contacts en attente." }
      : aiStopped
        ? { tone: "is-paused", title: "Lecture IA arrêtée", text: "Le moteur explore les sites mais ne les relit pas avec l’IA. Les contacts attendent." }
        : blocked && !silent
          ? {
              tone: "is-paused",
              title: "En attente de l’IA",
              text:
                blocked === "credit"
                  ? "OpenAI refuse les lectures (plus de crédit ou carte refusée). Recharge le compte : le moteur réessaie toutes les dix minutes et reprend seul."
                  : blocked === "budget"
                    ? `Le budget du jour (${whole.format(beat?.ai?.limit ?? 0)} $) est dépensé. Le moteur reprend demain, ou dès que tu relèves le budget ci-dessous.`
                    : "Aucune clé d’IA n’est configurée sur le serveur : le moteur ne visite rien sans la relecture.",
            }
          : silent
            ? {
                tone: "is-silent",
                title: "Silencieux",
                text: beat
                  ? `Aucune nouvelle depuis ${ago(beat.at).replace("il y a ", "")}. S’il ne repart pas d’ici une heure, préviens Benjamin : le service doit être relancé sur le serveur.`
                  : "Le moteur n’a pas encore parlé depuis sa mise à jour. Il se manifeste à sa prochaine visite.",
              }
            : beat.state === "visiting"
              ? { tone: "is-on", title: "En marche", text: `Dernier site visité : ${clubs.find((c) => c.club_key === beat.club)?.name ?? beat.club}, ${ago(beat.at)}.` }
              : beat.state === "discovering"
                ? { tone: "is-on", title: "Recherche de nouveaux clubs", text: "Le moteur interroge les sources ouvertes (Wikidata, OpenStreetMap)." }
                : beat.state === "paused"
                  ? { tone: "is-on", title: "Redémarre", text: "Le moteur reprend ses visites dans la minute." }
                  : { tone: "is-on", title: "À jour", text: "Tous les sites ont été vus récemment. Le moteur reprend dès qu’un site est à revoir." };

  const word = search.trim().toLowerCase();
  const matches = word.length >= 2 ? clubs.filter((c) => c.status !== "listed" && `${c.name} ${c.city} ${c.site}`.toLowerCase().includes(word)).slice(0, 8) : [];
  const waiting = control.priority.map((key) => clubs.find((c) => c.club_key === key) ?? { club_key: key, name: key });
  const total = Object.values(engine.sites).reduce((a, b) => a + b, 0);

  return (
    <div className="adm-engine">
      <section className={`adm-engine-state ${state.tone}`} aria-live="polite">
        <i aria-hidden="true" />
        <div>
          <h2>{state.title}</h2>
          <p>{state.text}</p>
        </div>
        <div className="adm-inline" style={{ gap: "0.5rem" }}>
          <button
            className={`adm-btn${control.scraping ? " is-quiet" : ""}`}
            disabled={busy === "scraping"}
            onClick={() =>
              void act(
                "scraping",
                { action: "scraping", value: !control.scraping },
                control.scraping ? "Scraping arrêté après le site en cours." : "Scraping relancé dans la minute.",
              )
            }
            title={control.scraping ? "Arrêter l’exploration de nouveaux sites" : "Relancer l’exploration"}
          >
            {control.scraping ? <Pause size={18} aria-hidden="true" /> : <Play size={18} aria-hidden="true" />}
            Scraping : {control.scraping ? "ON" : "OFF"}
          </button>
          <button
            className={`adm-btn${control.readingAi ? " is-quiet" : ""}`}
            disabled={busy === "readingAi"}
            onClick={() =>
              void act(
                "readingAi",
                { action: "readingAi", value: !control.readingAi },
                control.readingAi ? "Lecture IA arrêtée." : "Lecture IA relancée dans la minute.",
              )
            }
            title={control.readingAi ? "Arrêter l’analyse IA" : "Relancer l’analyse IA"}
          >
            {control.readingAi ? <Pause size={18} aria-hidden="true" /> : <Play size={18} aria-hidden="true" />}
            Lecture IA : {control.readingAi ? "ON" : "OFF"}
          </button>
        </div>
      </section>

      <dl className="adm-tiles">
        <Tile label="Sites visités sur 24 h" value={whole.format(engine.visitedDay)} hint={`sur ${whole.format(total - engine.sites.listed)} sites suivis`} />
        <Tile label="Contacts trouvés sur 24 h" value={whole.format(engine.found.day)} hint={`${whole.format(engine.found.week)} sur 7 jours`} />
        <Tile label="Sites jamais visités" value={whole.format(engine.sites.queued)} hint="ils passent en premier" />
        <Tile
          label="Sites qui ont donné des contacts"
          value={whole.format(engine.sites.ok)}
          hint={`${whole.format(engine.sites.empty)} sans rien · ${whole.format(engine.sites.blocked)} refusent les robots · ${whole.format(engine.sites.error)} en erreur`}
        />
      </dl>

      <section className="adm-engine-config" aria-labelledby="engine-config">
        <h3 id="engine-config">Configuration de recherche</h3>
        <div className="adm-engine-grid">
          <fieldset>
            <legend>Pays</legend>
            <div className="adm-checklist">
              <label key="all-countries">
                <input
                  type="checkbox"
                  checked={control.countries.length === scraperCountries.length}
                  disabled={busy === "countries"}
                  onChange={() =>
                    void act(
                      "countries",
                      { action: "countries", value: control.countries.length === scraperCountries.length ? [] : [...scraperCountries] },
                      control.countries.length === scraperCountries.length ? "Aucun pays sélectionné" : "Tous les pays sélectionnés",
                    )
                  }
                />
                <strong>Tous</strong>
              </label>
              {scraperCountries.map((country) => (
                <label key={country}>
                  <input
                    type="checkbox"
                    checked={control.countries.includes(country)}
                    disabled={busy === "countries"}
                    onChange={() =>
                      void act(
                        "countries",
                        {
                          action: "countries",
                          value: control.countries.includes(country)
                            ? control.countries.filter((c) => c !== country)
                            : [...control.countries, country],
                        },
                        control.countries.includes(country) ? `${country} retiré` : `${country} ajouté`,
                      )
                    }
                  />
                  {country}
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend>Postes</legend>
            <div className="adm-checklist">
              <label key="all-positions">
                <input
                  type="checkbox"
                  checked={control.positions.length === SCRAPER_POSITIONS.length}
                  disabled={busy === "positions"}
                  onChange={() =>
                    void act(
                      "positions",
                      { action: "positions", value: control.positions.length === SCRAPER_POSITIONS.length ? [] : [...SCRAPER_POSITIONS] },
                      control.positions.length === SCRAPER_POSITIONS.length ? "Aucun poste sélectionné" : "Tous les postes sélectionnés",
                    )
                  }
                />
                <strong>Tous</strong>
              </label>
              {SCRAPER_POSITIONS.map((position) => (
                <label key={position}>
                  <input
                    type="checkbox"
                    checked={control.positions.includes(position)}
                    disabled={busy === "positions"}
                    onChange={() =>
                      void act(
                        "positions",
                        {
                          action: "positions",
                          value: control.positions.includes(position)
                            ? control.positions.filter((p) => p !== position)
                            : [...control.positions, position],
                        },
                        control.positions.includes(position) ? `${position} retiré` : `${position} ajouté`,
                      )
                    }
                  />
                  {position}
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend>Catégories d'âge</legend>
            <div className="adm-checklist">
              <label key="all-categories">
                <input
                  type="checkbox"
                  checked={control.ageCategories.length === SCRAPER_AGE_CATEGORIES.length}
                  disabled={busy === "ageCategories"}
                  onChange={() =>
                    void act(
                      "ageCategories",
                      { action: "ageCategories", value: control.ageCategories.length === SCRAPER_AGE_CATEGORIES.length ? [] : [...SCRAPER_AGE_CATEGORIES] },
                      control.ageCategories.length === SCRAPER_AGE_CATEGORIES.length ? "Aucune catégorie sélectionnée" : "Toutes les catégories sélectionnées",
                    )
                  }
                />
                <strong>Tous</strong>
              </label>
              {SCRAPER_AGE_CATEGORIES.map((category) => (
                <label key={category}>
                  <input
                    type="checkbox"
                    checked={control.ageCategories.includes(category)}
                    disabled={busy === "ageCategories"}
                    onChange={() =>
                      void act(
                        "ageCategories",
                        {
                          action: "ageCategories",
                          value: control.ageCategories.includes(category)
                            ? control.ageCategories.filter((c) => c !== category)
                            : [...control.ageCategories, category],
                        },
                        control.ageCategories.includes(category) ? `${category} retiré` : `${category} ajouté`,
                      )
                    }
                  />
                  {category}
                </label>
              ))}
            </div>
          </fieldset>
        </div>
      </section>

      <section className="adm-engine-ai" aria-labelledby="engine-ai">
        <h3 id="engine-ai">Lecture par l’IA</h3>
        <p className="adm-note">
          Chaque site visité est relu par l’IA : un club n’est compté comme fait qu’une fois lu. Le budget est une limite par jour, le moteur
          s’arrête tout seul quand il est atteint. Coût mesuré : environ 0,10 $ par club.
        </p>
        <div className="adm-engine-budget">
          <label>
            Budget par jour ($)
            <input
              type="number"
              inputMode="decimal"
              min={0}
              max={200}
              step={1}
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
              aria-label="Budget de l’IA par jour, en dollars"
            />
          </label>
          <button
            className="adm-btn is-quiet"
            disabled={busy === "budget" || !Number.isFinite(Number(budget)) || budget === "" || Number(budget) === control.aiDailyUsd}
            onClick={() => void act("budget", { action: "budget", dollars: Number(budget) }, `Budget : ${budget} $ par jour.`)}
          >
            Enregistrer
          </button>
          <span className="adm-note">
            Dépensé aujourd’hui : {beat?.ai ? `${beat.ai.usd.toFixed(2)} $` : "—"} sur {control.aiDailyUsd} $
          </span>
        </div>
        {beat?.progress ? (
          <ul className="adm-engine-progress" aria-label="Clubs relus par pays">
            {Object.entries(beat.progress).map(([country, p]) => (
              <li key={country}>
                <span>{country}</span>
                <progress max={Math.max(1, p.total)} value={p.read} aria-label={`${country} : ${p.read} clubs relus sur ${p.total}`} />
                <b>
                  {whole.format(p.read)} / {whole.format(p.total)}
                </b>
              </li>
            ))}
          </ul>
        ) : (
          <p className="adm-note">L’avancement par pays s’affiche dès que le moteur a visité un club.</p>
        )}
        <p className="adm-note">
          Quand tous les clubs d’un pays sont relus, le moteur passe au suivant, dans l’ordre des pays cochés dans « À vérifier ». Une fois
          tous les pays relus, il cherche de nouveaux clubs et de nouveaux contacts chaque jour, sans jamais reprendre ce qu’il connaît déjà.
        </p>
      </section>

      <div className="adm-engine-grid">
        <section aria-labelledby="engine-pace">
          <h3 id="engine-pace">Rythme</h3>
          <p className="adm-note">Le temps laissé entre deux sites. Plus lent, le moteur pèse moins sur le serveur.</p>
          <div className="adm-seg is-wide" role="group" aria-label="Rythme du moteur">
            {paces.map((p) => (
              <button
                key={p.seconds}
                aria-pressed={control.pauseSeconds === p.seconds}
                disabled={busy === "pace"}
                title={p.hint}
                onClick={() => void act("pace", { action: "pace", seconds: p.seconds }, `Rythme : ${p.label.toLowerCase()} (${p.hint}).`)}
              >
                {p.label}
              </button>
            ))}
          </div>
        </section>
        <section aria-labelledby="engine-discover">
          <h3 id="engine-discover">Nouveaux clubs</h3>
          <p className="adm-note">
            Chaque semaine, le moteur demande aux sources ouvertes les clubs des pays cochés dans « À vérifier ». Tu peux lancer
            cette recherche tout de suite.
          </p>
          <button
            className="adm-btn is-quiet"
            disabled={busy === "discover" || control.discoverNow}
            onClick={() => void act("discover", { action: "discover" }, "Recherche de nouveaux clubs demandée : elle part dans la minute.")}
          >
            <Telescope size={18} aria-hidden="true" />
            {control.discoverNow ? "Recherche demandée…" : "Chercher de nouveaux clubs maintenant"}
          </button>
        </section>
      </div>

      <section aria-labelledby="engine-visit">
        <h3 id="engine-visit">Visiter un site en priorité</h3>
        <p className="adm-note">Cherche un club : son site passe devant tous les autres, même s’il a été vu récemment.</p>
        <label className="adm-search">
          <Search size={18} aria-hidden="true" />
          <input type="search" placeholder="Nom du club, ville ou adresse du site" aria-label="Chercher un site à visiter" value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
        {matches.length > 0 && (
          <ul className="adm-engine-sites">
            {matches.map((c) => (
              <li key={c.club_key}>
                <span>
                  <strong>{c.name}</strong>
                  <small>
                    {siteStatus[c.status]} · vu {ago(c.last_crawl)}
                  </small>
                </span>
                <button
                  className="adm-btn is-quiet is-small"
                  disabled={busy === c.club_key || control.priority.includes(c.club_key)}
                  onClick={() => void act(c.club_key, { action: "visit", club: c.club_key }, `${c.name} sera visité en priorité.`)}
                >
                  {control.priority.includes(c.club_key) ? "En file" : "Visiter maintenant"}
                </button>
              </li>
            ))}
          </ul>
        )}
        {word.length >= 2 && matches.length === 0 && <p className="adm-note">Aucun site suivi ne correspond. Tu peux en ajouter un dans « À vérifier ».</p>}
        {waiting.length > 0 && (
          <ul className="adm-engine-sites is-waiting">
            {waiting.map((c) => (
              <li key={c.club_key}>
                <span>
                  <strong>{c.name}</strong>
                  <small>En file prioritaire</small>
                </span>
                <button className="adm-btn is-quiet is-small" disabled={busy === c.club_key} onClick={() => void act(c.club_key, { action: "unvisit", club: c.club_key }, `${c.name} retiré de la file.`)}>
                  Retirer
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="engine-journal">
        <h3 id="engine-journal">Journal</h3>
        {engine.journal.length === 0 ? (
          <p className="adm-note">Le journal se remplit à la prochaine visite du moteur.</p>
        ) : (
          <div className="adm-table-wrap" tabIndex={0} role="region" aria-label="Journal du moteur, défilement horizontal possible">
            <table className="adm-table is-dense">
              <thead>
                <tr>
                  <th scope="col">Quand</th>
                  <th scope="col">Site</th>
                  <th scope="col">Résultat</th>
                  <th scope="col" className="is-num">
                    Pages
                  </th>
                  <th scope="col" className="is-num">
                    Nouveaux contacts
                  </th>
                </tr>
              </thead>
              <tbody>
                {engine.journal.map((e, i) => (
                  <tr key={`${e.at}-${i}`}>
                    <td>{dateTime.format(new Date(e.at))}</td>
                    <th scope="row">
                      {e.discover ? `Recherche de clubs · ${e.discover}` : (clubs.find((c) => c.club_key === e.club)?.name ?? e.club)}
                      {(e.note || e.error) && <small>{e.error ? `Source indisponible : ${e.error}` : e.note}</small>}
                    </th>
                    <td>
                      {e.discover ? (
                        e.error ? (
                          <span className="adm-status is-off">Indisponible</span>
                        ) : (
                          `${whole.format(e.added ?? 0)} nouveau${(e.added ?? 0) > 1 ? "x" : ""} sur ${whole.format(e.known ?? 0)}`
                        )
                      ) : (
                        <span className={`adm-status${e.status === "ok" ? " is-new" : e.status === "blocked" || e.status === "error" ? " is-off" : ""}`}>
                          {siteStatus[e.status ?? ""] ?? e.status}
                        </span>
                      )}
                    </td>
                    <td className="is-num">{e.discover ? "" : whole.format(e.pages ?? 0)}</td>
                    <td className="is-num">
                      {e.discover ? whole.format(e.contacts ?? 0) : whole.format(e.added ?? 0)}
                      {!e.discover && (e.offers ?? 0) > 0 && <small>+ {e.offers} annonce{(e.offers ?? 0) > 1 ? "s" : ""}</small>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
