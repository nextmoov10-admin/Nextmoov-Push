"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, CheckCheck, Download, ExternalLink, ImagePlus, Mail, Megaphone, Phone, Plus, Upload, X } from "lucide-react";
import {
  AdminError,
  readQueue,
  writeQueue,
  type Queue,
  type QueueClub,
  type QueueFinding,
  type QueueOffer,
} from "@/lib/admin-client";
import { duplicatesOf, findingBucket, type FindingBucket } from "@/lib/finding-sort";
import { classifyRole, contactOffer, rolePriority } from "@/lib/contact-rules";
import { regions } from "@/lib/demo";
import { contactTiers } from "@/lib/network";

const plain = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
const statusWords: Record<QueueClub["status"], string> = {
  queued: "En attente de visite",
  ok: "Contacts trouvés",
  empty: "Aucun contact trouvé",
  blocked: "Refuse les robots",
  error: "Site injoignable",
  listed: "Sans site à visiter",
};

/** Convert findings to CSV format */
function findingsToCSV(findings: QueueFinding[], clubs: QueueClub[]): string {
  const clubMap = new Map(clubs.map((c) => [c.club_key, c]));
  const rows: string[] = ["Club,Région,Pays,Contact,Type,Email,Téléphone,Rôle,Source"];

  for (const f of findings) {
    const club = clubMap.get(f.club_key);
    if (!club) continue;
    const value = f.kind === "phone" ? f.value : "";
    const email = f.kind === "email" ? f.value : "";
    const row = [
      club.name,
      club.region,
      club.country || "France",
      f.person_name || "",
      f.kind,
      email,
      value,
      f.role_raw || "",
      f.source_url || "",
    ]
      .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
      .join(",");
    rows.push(row);
  }
  return rows.join("\n");
}

/** Download CSV file */
function downloadCSV(content: string, filename: string) {
  const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
  const link = document.createElement("a");
  const url = URL.createObjectURL(blob);
  link.setAttribute("href", url);
  link.setAttribute("download", filename);
  link.style.visibility = "hidden";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
const usualRoles = [
  "Contact du club",
  "Secrétariat",
  "Président",
  "Directeur sportif",
  "Responsable technique",
  "Entraîneur adjoint",
  "Entraîneur des gardiens",
  "Préparateur physique",
  "Responsable des jeunes",
  "Responsable formation",
  "Recruteur",
  "Entraîneur Seniors",
  "Entraîneur U19",
  "Entraîneur U17",
  "Entraîneur U15",
];

/** What the catalogue will show for a role typed by the reviewer. */
const bucketWords: Record<FindingBucket, string> = { sure: "Sûr", check: "À regarder", off: "Hors sujet", hold: "En réserve" };
// What went through the whole method (visit, then reading by a model) is the queue to check.
// The last filter is the rest: found by the engine, still waiting for its reading.
const bucketFilters = [
  { id: "all", label: "Tous" },
  { id: "sure", label: "Sûrs" },
  { id: "check", label: "À regarder" },
  { id: "aside", label: "Hors recherche" },
  { id: "unread", label: "Pas encore relus" },
] as const;
const wasRead = (f: { methods: string[] }) => f.methods.includes("ia");
/** A batch holds what one request can publish while the admin waits. */
const BATCH = 60;

function preview(role: string, kind: "phone" | "email") {
  const sorted = classifyRole(role || "club");
  if (!sorted) return null;
  const offer = contactOffer(sorted, kind, false);
  const tier = contactTiers.find((t) => t.id === offer.tier)!.label;
  return `${sorted.role} · ${tier} · 1 Moov`;
}

/** The scraper proposes, the team decides: contacts waiting to be checked, club by club. */
export function AdminReview({
  query,
  onToast,
  onCount,
  onOffer,
  handled,
}: {
  query: string;
  onToast: (message: string) => void;
  onCount: (pending: number) => void;
  /** Opens the opportunity form, filled with what the announcement says. */
  onOffer: (offer: QueueOffer, club: QueueClub) => void;
  /** Announcement just turned into an opportunity: it leaves the queue. */
  handled: string | null;
}) {
  const [queue, setQueue] = useState<Queue | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState("");
  const [adding, setAdding] = useState(false);
  const [site, setSite] = useState({ name: "", region: "", site: "", kind: "club" });
  const [error, setError] = useState("");
  const [shown, setShown] = useState(12);
  const [fixes, setFixes] = useState<Record<string, string>>({});
  const [direct, setDirect] = useState("");
  const [bucket, setBucket] = useState<(typeof bucketFilters)[number]["id"]>("all");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const apply = (next: Queue) => {
    setQueue(next);
    onCount(next.totals.pending);
  };
  // The server sends what this screen shows: a kind of contact, a search, a number of clubs.
  const view = { bucket, q: query.trim(), limit: shown };
  const viewRef = useRef(view);
  viewRef.current = view;
  useEffect(() => {
    let active = true;
    // Typing a search waits a moment before asking; the rest asks at once.
    const timer = setTimeout(
      () => {
        readQueue(viewRef.current)
          .then((next) => active && apply(next))
          .catch(() => active && !queue && setFailed(true));
      },
      queue ? 300 : 0,
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bucket, query, shown]);

  const act = async (key: string, body: Record<string, unknown>, message: string | ((next: Queue) => string)) => {
    setBusy(key);
    setError("");
    try {
      const next = await writeQueue({ ...body, view: viewRef.current });
      apply(next);
      onToast(typeof message === "string" ? message : message(next));
      return true;
    } catch (e) {
      setError(e instanceof AdminError ? e.message : "Une erreur est survenue. Réessaie.");
      return false;
    } finally {
      setBusy("");
    }
  };

  useEffect(() => {
    if (!handled) return;
    writeQueue({ action: "offer-done", id: handled, view: viewRef.current })
      .then(apply)
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handled]);

  // What the sorting says of each finding, read once per queue.
  const sorted = useMemo(() => {
    const map = new Map<string, { bucket: FindingBucket; why: string }>();
    if (!queue) return map;
    // The server sorts the whole queue; without its answer the page sorts what it holds.
    if (queue.sorted) return new Map(Object.entries(queue.sorted));
    const clubs = new Map(queue.clubs.map((c) => [c.club_key, c]));
    const twins = duplicatesOf(queue.findings, (key) => clubs.get(key)?.name ?? key);
    for (const f of queue.findings) {
      const club = clubs.get(f.club_key);
      map.set(f.id, findingBucket(f, { site: club?.site ?? "", agency: club?.origin === "agence", note: club?.note }, twins.get(f.id)));
    }
    return map;
  }, [queue]);
  const shelfOf = (f: QueueFinding) => {
    const b = sorted.get(f.id)?.bucket;
    return !wasRead(f) ? "unread" : b === "sure" ? "sure" : b === "check" ? "check" : "aside";
  };
  const counts = useMemo(() => {
    if (queue?.counts) return queue.counts;
    const n = { all: 0, sure: 0, check: 0, aside: 0, unread: 0 };
    for (const f of queue?.findings ?? []) {
      n[shelfOf(f)]++;
      if (wasRead(f)) n.all++;
    }
    return n;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sorted, queue]);
  const groups = useMemo(() => {
    if (!queue) return [];
    const words = plain(query).trim().split(/\s+/).filter(Boolean);
    const byClub = new Map<string, QueueFinding[]>();
    for (const f of queue.findings) {
      if (bucket === "all" ? !wasRead(f) : shelfOf(f) !== bucket) continue;
      byClub.set(f.club_key, [...(byClub.get(f.club_key) ?? []), f]);
    }
    const offersOf = new Map<string, QueueOffer[]>();
    // Announcements are shown with the whole queue only: a filter is about contacts.
    if (bucket === "all") for (const o of queue.offers ?? []) offersOf.set(o.club_key, [...(offersOf.get(o.club_key) ?? []), o]);
    return queue.clubs
      .filter((c) => byClub.has(c.club_key) || offersOf.has(c.club_key))
      .filter((c) => words.every((w) => plain(`${c.name} ${c.region}`).includes(w)))
      .map((club) => ({
        club,
        // The roles players look for first come first: coach, sporting director, president…
        findings: (byClub.get(club.club_key) ?? [])
          .map((f, i) => ({ f, i, rank: rolePriority(classifyRole(f.role_raw || "club")?.role ?? "") }))
          .sort((a, b) => a.rank - b.rank || a.i - b.i)
          .map((x) => x.f),
        offers: offersOf.get(club.club_key) ?? [],
      }))
      .sort((a, b) => b.offers.length - a.offers.length || b.findings.length - a.findings.length);
  }, [queue, query, bucket, sorted]);
  const batchDone = (verb: string) => (next: Queue) => {
    const { done = 0, skipped = 0 } = next.batch ?? {};
    return `${done} contact${done > 1 ? "s" : ""} ${verb}${done > 1 ? "s" : ""}${skipped ? `, ${skipped} laissé${skipped > 1 ? "s" : ""} de côté` : ""}.`;
  };
  const idsOf = (list: QueueFinding[], which: FindingBucket) =>
    list.filter((f) => sorted.get(f.id)?.bucket === which).map((f) => f.id).slice(0, BATCH);

  if (failed)
    return <p className="adm-empty">La file de vérification n’a pas pu être chargée. Recharge la page.</p>;
  if (!queue) return <p className="adm-empty" role="status">Chargement des contacts à vérifier…</p>;

  const listed = queue.clubs.filter((c) => c.status !== "listed");
  const followed = { length: queue.sites?.followed ?? listed.length };
  const visited = queue.sites?.visited ?? listed.filter((c) => c.status !== "queued").length;
  const blocked = queue.sites?.blocked ?? queue.clubs.filter((c) => c.status === "blocked" || c.status === "error").length;
  const total = queue.sites?.total ?? queue.clubs.length;
  return (
    <div className="adm-review">
      <dl className="adm-figures">
        <div>
          <dd>{queue.totals.pending}</dd>
          <dt>
            contacts à vérifier
            {queue.offers?.length ? ` · ${queue.offers.length} annonce${queue.offers.length > 1 ? "s" : ""}` : ""}
          </dt>
        </div>
        <div>
          <dd>{queue.totals.month}</dd>
          <dt>trouvés depuis 30 jours</dt>
        </div>
        <div>
          <dd>{queue.totals.approved}</dd>
          <dt>validés</dt>
        </div>
        <div>
          <dd>
            {visited}
            <small> / {followed.length}</small>
          </dd>
          <dt>sites visités</dt>
        </div>
        <div>
          <dd>{blocked}</dd>
          <dt>fermés ou injoignables</dt>
        </div>
      </dl>
      {error && (
        <p className="adm-error" role="alert">
          {error}
        </p>
      )}

      {queue.reports?.length > 0 && (
        <section className="adm-club adm-gone" aria-label="Contacts signalés par des joueurs">
          <header>
            <div className="adm-line">
              <strong>
                Signalés par des joueurs : {queue.reports.length} contact{queue.reports.length > 1 ? "s" : ""}
              </strong>
              <span>
                Un joueur dit que le contact ne répond plus. Vérifie, puis rends-lui son Moov ou confirme le
                contact.
              </span>
            </div>
          </header>
          <ul>
            {queue.reports.map((r) => (
              <li key={r.id} className="adm-finding is-gone">
                <div className="adm-found">
                  <Phone size={18} aria-hidden="true" />
                  <div>
                    <strong>{r.value || r.role}</strong>
                    <span>
                      {[r.club, r.role].filter(Boolean).join(" · ")} · signalé le{" "}
                      {new Date(r.created_at).toLocaleDateString("fr-FR")}
                      {r.note ? ` · « ${r.note} »` : ""}
                      {/^https?:\/\//.test(r.source) && (
                        <>
                          {" · "}
                          <a href={r.source} target="_blank" rel="noreferrer noopener">
                            voir la page source
                            <ExternalLink size={13} aria-hidden="true" />
                          </a>
                        </>
                      )}
                    </span>
                  </div>
                </div>
                <div className="adm-inline">
                  <button
                    className="adm-btn is-quiet is-small"
                    disabled={Boolean(busy)}
                    onClick={() => void act(r.id, { action: "report-refund", id: r.id }, "Moov rendu au joueur.")}
                  >
                    <Check size={16} aria-hidden="true" />
                    Rendre le Moov
                  </button>
                  <button
                    className="adm-btn is-quiet is-small"
                    disabled={Boolean(busy)}
                    onClick={() => void act(`x:${r.id}`, { action: "report-refuse", id: r.id }, "Contact confirmé.")}
                  >
                    <X size={16} aria-hidden="true" />
                    Le contact est bon
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {queue.gone?.length > 0 && (
        <section className="adm-club adm-gone" aria-label="Contacts publiés à recontrôler">
          <header>
            <div className="adm-line">
              <strong>À recontrôler : {queue.gone.length} contact{queue.gone.length > 1 ? "s" : ""} en ligne</strong>
              <span>
                Leur site ne les affiche plus depuis au moins deux visites. Ouvre la page, puis garde ou retire.
              </span>
            </div>
          </header>
          <ul>
            {queue.gone.map((f) => {
              const Icon = f.kind === "phone" ? Phone : Mail;
              return (
                <li key={f.id} className="adm-finding is-gone">
                  <div className="adm-found">
                    <Icon size={18} aria-hidden="true" />
                    <div>
                      <strong>{f.value}</strong>
                      <span>
                        {queue.clubs.find((c) => c.club_key === f.club_key)?.name ?? f.club_key}
                        {f.role_raw ? ` · ${f.role_raw}` : ""} · vu pour la dernière fois le{" "}
                        {new Date(f.last_seen).toLocaleDateString("fr-FR")} ·{" "}
                        <a href={f.source_url} target="_blank" rel="noreferrer noopener">
                          voir la page source
                          <ExternalLink size={13} aria-hidden="true" />
                        </a>
                      </span>
                    </div>
                  </div>
                  <div className="adm-inline">
                    <button
                      className="adm-btn is-quiet is-small"
                      disabled={Boolean(busy)}
                      onClick={() => void act(f.id, { action: "keep", id: f.id }, "Gardé : il reste en ligne.")}
                    >
                      <Check size={16} aria-hidden="true" />
                      Toujours bon
                    </button>
                    <button
                      className="adm-btn is-quiet is-small"
                      disabled={Boolean(busy)}
                      onClick={() => void act(`x:${f.id}`, { action: "retire", id: f.id }, "Retiré de l’app.")}
                    >
                      <X size={16} aria-hidden="true" />
                      Retirer de l’app
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {groups.length === 0 && (
        <p className="adm-empty">
          {queue.totals.pending || queue.offers?.length
            ? "Aucun club ne correspond à cette recherche."
            : "Rien à vérifier pour l’instant. Le moteur continue ses visites."}
        </p>
      )}
      <div className="adm-sort" role="group" aria-label="Tri des contacts à vérifier">
        <div className="adm-seg">
          {bucketFilters.map((b) => (
            <button
              key={b.id}
              aria-pressed={bucket === b.id}
              onClick={() => {
                setBucket(b.id);
                setShown(12);
              }}
            >
              {b.label}
              <span> {(counts[b.id] ?? 0).toLocaleString("fr-FR")}</span>
            </button>
          ))}
        </div>
        {(() => {
          const sure = idsOf(groups.slice(0, shown).flatMap((g) => g.findings), "sure");
          const off = idsOf(queue.findings, "off");
          return (
            <div className="adm-inline">
              {sure.length > 0 && (
                <button
                  className="adm-btn is-small"
                  disabled={Boolean(busy)}
                  onClick={() => {
                    if (window.confirm(`Mettre en ligne les ${sure.length} contacts sûrs des clubs affichés ?\n\nIls sont publiés avec la fonction et le nom proposés. Tu peux encore corriger chaque fiche ensuite.`))
                      void act("many", { action: "approve-many", ids: sure }, batchDone("validé"));
                  }}
                >
                  <CheckCheck size={16} aria-hidden="true" />
                  {busy === "many" ? "Validation…" : `Valider les ${sure.length} sûrs affichés`}
                </button>
              )}
              {off.length > 0 && (
                <button
                  className="adm-btn is-quiet is-small"
                  disabled={Boolean(busy)}
                  onClick={() => {
                    if (window.confirm(`Rejeter ${off.length} contacts hors sujet (trésorier, presse, partenariats…) ?`))
                      void act("many-off", { action: "reject-many", ids: off }, batchDone("rejeté"));
                  }}
                >
                  <X size={16} aria-hidden="true" />
                  {busy === "many-off" ? "Rejet…" : `Rejeter ${off.length} hors sujet`}
                </button>
              )}
            </div>
          );
        })()}
        <div className="adm-inline">
          <button
            className="adm-btn is-quiet is-small"
            disabled={Boolean(busy) || queue.findings.length === 0}
            onClick={() => {
              const csv = findingsToCSV(queue.findings, queue.clubs);
              downloadCSV(csv, `nextmoov-contacts-${new Date().toISOString().slice(0, 10)}.csv`);
            }}
          >
            <Download size={16} aria-hidden="true" />
            Exporter en CSV
          </button>
          <button
            className="adm-btn is-quiet is-small"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload size={16} aria-hidden="true" />
            Importer CSV
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv"
            style={{ display: "none" }}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              const reader = new FileReader();
              reader.onload = (event) => {
                const content = event.target?.result;
                if (typeof content !== "string") return;
                // For now, just show a message
                onToast("Fonction d'import en préparation. Veuillez patienter.");
              };
              reader.readAsText(file);
            }}
          />
        </div>
      </div>
      <p className="adm-note adm-sort-note">
        {bucket === "unread"
          ? `Ces contacts ont été trouvés par le moteur mais pas encore relus par l’IA : mieux vaut attendre leur relecture avant de les valider. Quand cette liste est vide, toute la recherche est passée par la méthode complète.`
          : `Ici, uniquement les contacts passés par la méthode complète : visite du site, puis relecture par l’IA. ${(counts.unread ?? 0).toLocaleString("fr-FR")} autres attendent encore leur relecture, sous « Pas encore relus ».`}
      </p>
      <p className="adm-note adm-sort-note">
        « Sûr » : le site présente lui-même ce numéro ou cette adresse comme un moyen de joindre le club (lien cliquable, ou adresse à son nom de
        domaine). Rien n’est publié sans ton clic.
      </p>
      {groups.slice(0, shown).map(({ club, findings, offers }) => (
        <section key={club.club_key} className="adm-club" aria-label={club.name}>
          <header>
            <span className="adm-thumb" aria-hidden="true">
              {club.logo ? <img src={club.logo} alt="" /> : club.name.slice(0, 2).toUpperCase()}
            </span>
            <div className="adm-line">
              <strong>{club.name}</strong>
              <span>
                {[
                  club.city,
                  club.region,
                  club.country !== "France" ? club.country : "",
                  club.origin === "agence" ? "agence d’agents" : "",
                  club.inCatalogue ? "déjà dans le Réseau" : club.origin === "agence" ? "nouvelle agence" : "nouveau club",
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </div>
            <a className="adm-btn is-quiet is-small" href={club.site} target="_blank" rel="noreferrer noopener">
              {club.status === "listed" ? "Fiche source" : club.origin === "agence" ? "Site de l’agence" : "Site du club"}
              <ExternalLink size={15} aria-hidden="true" />
            </a>
            {findings.filter((f) => !["off", "hold"].includes(sorted.get(f.id)?.bucket ?? "")).length > 1 && (
              <button
                className="adm-btn is-quiet is-small"
                disabled={Boolean(busy)}
                onClick={() => {
                  const ids = findings.filter((f) => !["off", "hold"].includes(sorted.get(f.id)?.bucket ?? "")).map((f) => f.id).slice(0, BATCH);
                  if (window.confirm(`Mettre en ligne les ${ids.length} contacts de ${club.name} ?\n\nIls sont publiés avec la fonction et le nom proposés, y compris ceux marqués « À regarder ». Les hors-sujet et les contacts en réserve ne sont pas pris.`))
                    void act(`all:${club.club_key}`, { action: "approve-many", ids }, batchDone("validé"));
                }}
              >
                {busy === `all:${club.club_key}` ? "Validation…" : `Tout valider (${Math.min(BATCH, findings.filter((f) => !["off", "hold"].includes(sorted.get(f.id)?.bucket ?? "")).length)})`}
              </button>
            )}
            {idsOf(findings, "sure").length > 1 && (
              <button
                className="adm-btn is-small"
                disabled={Boolean(busy)}
                onClick={() =>
                  void act(`many:${club.club_key}`, { action: "approve-many", ids: idsOf(findings, "sure") }, batchDone("validé"))
                }
              >
                <CheckCheck size={16} aria-hidden="true" />
                {busy === `many:${club.club_key}` ? "Validation…" : `Valider les ${idsOf(findings, "sure").length} sûrs`}
              </button>
            )}
          </header>
          {!club.logo && club.logo_url && (
            <div className="adm-logo">
              {/* Shown from the club's own site, for the reviewer only. */}
              <img src={club.logo_url} alt={`Logo trouvé pour ${club.name}`} referrerPolicy="no-referrer" />
              <span>Logo trouvé sur le site. Est-ce bien celui du club ?</span>
              <button
                className="adm-btn is-quiet is-small"
                disabled={Boolean(busy)}
                onClick={() => void act(`logo:${club.club_key}`, { action: "use-logo", club_key: club.club_key }, "Logo ajouté au club.")}
              >
                <ImagePlus size={16} aria-hidden="true" />
                {busy === `logo:${club.club_key}` ? "Ajout…" : "Utiliser ce logo"}
              </button>
            </div>
          )}
          {offers.map((o) => (
            <div key={o.id} className="adm-offer">
              <Megaphone size={18} aria-hidden="true" />
              <div>
                <strong>{o.title}</strong>
                <p>{o.excerpt}</p>
                <span>
                  {o.date_text ? `Date repérée : ${o.date_text} · ` : ""}
                  <a href={o.source_url} target="_blank" rel="noreferrer noopener">
                    voir l’annonce
                    <ExternalLink size={13} aria-hidden="true" />
                  </a>
                </span>
              </div>
              <div className="adm-inline">
                <button className="adm-btn is-small" disabled={Boolean(busy)} onClick={() => onOffer(o, club)}>
                  <Plus size={16} aria-hidden="true" />
                  Créer l’opportunité
                </button>
                <button
                  className="adm-btn is-quiet is-small"
                  disabled={Boolean(busy)}
                  onClick={() => void act(`o:${o.id}`, { action: "offer-ignore", id: o.id }, "Annonce écartée.")}
                >
                  <X size={16} aria-hidden="true" />
                  Ignorer
                </button>
              </div>
            </div>
          ))}
          <ul>
            {findings.map((f) => (
              <FindingRow key={f.id} finding={f} sort={sorted.get(f.id)} busy={busy} onAct={act} />
            ))}
          </ul>
          {queue.hidden?.[club.club_key] ? (
            <p className="adm-note adm-club-more">
              + {queue.hidden[club.club_key].toLocaleString("fr-FR")} autres contacts pour ce club : ils s’affichent une fois ceux-ci validés ou
              rejetés.
            </p>
          ) : null}
        </section>
      ))}
      {(queue.groupTotal ?? groups.length) > shown && (
        <button className="adm-btn is-quiet adm-more" onClick={() => setShown((n) => n + 12)}>
          Afficher la suite ({((queue.groupTotal ?? groups.length) - shown).toLocaleString("fr-FR")} clubs)
        </button>
      )}

      <h2 className="adm-section">Demandes, information légale et réglages</h2>
      <section className="adm-club adm-gone" aria-label="Demandes de retrait">
        <header>
          <div className="adm-line">
            <strong>
              Demandes de retrait : {queue.removals?.length ?? 0}
            </strong>
            <span>
              Une personne référencée demande à sortir du Réseau. Vérifie que le numéro ou l’e-mail est bien le
              sien, puis retire : la fiche disparaît partout, les joueurs qui l’avaient sont remboursés et le
              moteur ne la reprendra plus. À traiter sous un mois au plus tard.
            </span>
          </div>
        </header>
        <ul>
          {(queue.removals ?? []).map((r) => (
            <li key={r.id} className="adm-finding is-gone">
              <div className="adm-found">
                <X size={18} aria-hidden="true" />
                <div>
                  <strong>{r.name}</strong>
                  <span>
                    {[r.club, r.reply_email].filter(Boolean).join(" · ")}
                    {r.club || r.reply_email ? " · " : ""}demandé le{" "}
                    {new Date(r.created_at).toLocaleDateString("fr-FR")}
                    {r.message ? ` · « ${r.message} »` : ""}
                  </span>
                </div>
              </div>
              <div className="adm-inline">
                <label className="visually-hidden" htmlFor={`rm-${r.id}`}>
                  Numéro ou e-mail à retirer pour {r.name}
                </label>
                <input
                  id={`rm-${r.id}`}
                  className="adm-input is-small"
                  value={fixes[r.id] ?? r.value}
                  onChange={(e) => setFixes({ ...fixes, [r.id]: e.target.value })}
                />
                <button
                  className="adm-btn is-quiet is-small"
                  disabled={Boolean(busy)}
                  onClick={() =>
                    void act(
                      r.id,
                      { action: "removal-do", id: r.id, value: fixes[r.id] ?? r.value },
                      "Coordonnée retirée partout.",
                    )
                  }
                >
                  <Check size={16} aria-hidden="true" />
                  Retirer
                </button>
                <button
                  className="adm-btn is-quiet is-small"
                  disabled={Boolean(busy)}
                  onClick={() => void act(`x:${r.id}`, { action: "removal-refuse", id: r.id }, "Demande classée.")}
                >
                  <X size={16} aria-hidden="true" />
                  Classer sans retirer
                </button>
              </div>
            </li>
          ))}
          <li className="adm-finding">
            <div className="adm-found">
              <Mail size={18} aria-hidden="true" />
              <div>
                <strong>Demande reçue par e-mail ou par téléphone</strong>
                <span>Saisis le numéro ou l’e-mail à retirer.</span>
              </div>
            </div>
            <div className="adm-inline">
              <label className="visually-hidden" htmlFor="rm-direct">
                Numéro ou e-mail à retirer
              </label>
              <input
                id="rm-direct"
                className="adm-input is-small"
                value={direct}
                onChange={(e) => setDirect(e.target.value)}
              />
              <button
                className="adm-btn is-quiet is-small"
                disabled={Boolean(busy) || direct.trim().length < 3}
                onClick={async () => {
                  if (await act("rm-direct", { action: "removal-direct", value: direct }, "Coordonnée retirée partout."))
                    setDirect("");
                }}
              >
                <Check size={16} aria-hidden="true" />
                Retirer
              </button>
            </div>
          </li>
        </ul>
      </section>

      <NoticeBoard
        board={queue.notices}
        busy={Boolean(busy)}
        onSend={(ids) =>
          act("notices", { action: "notices-send", ids }, `Message d’information envoyé à ${ids.length} contact(s).`)
        }
      />

      {queue.players && (
        <section className="adm-club adm-players" aria-label="Qui sont les joueurs">
          <header>
            <div className="adm-line">
              <strong>
                Joueurs : {queue.players.total} profil{queue.players.total > 1 ? "s" : ""} enregistré
                {queue.players.total > 1 ? "s" : ""}
              </strong>
              <span>
                Ce que les joueurs disent d’eux à l’inscription et dans leur profil. Ces réponses servent aussi au
                score de compatibilité qu’ils voient sur les clubs et les contacts.
              </span>
            </div>
          </header>
          {queue.players.total > 0 && (
            <div className="adm-stats">
              {(
                [
                  ["position", "Poste"],
                  ["level", "Niveau"],
                  ["age", "Âge"],
                  ["region", "Région"],
                  ["goal", "Objectif"],
                ] as const
              ).map(([key, title]) => (
                <div key={key}>
                  <h4>{title}</h4>
                  {queue.players![key].length === 0 ? (
                    <p className="adm-note">Pas encore de réponse.</p>
                  ) : (
                    <ul>
                      {queue.players![key].map((row) => (
                        <li key={row.label}>
                          <span>{row.label}</span>
                          <i style={{ width: `${(row.n / queue.players!.total) * 100}%` }} />
                          <b>{row.n}</b>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <fieldset className="adm-countries">
        <legend>Pays où le moteur cherche de nouveaux clubs</legend>
        {(queue.allCountries ?? []).map((country) => {
          const on = queue.countries.includes(country);
          return (
            <label key={country} className={on ? "is-on" : ""}>
              <input
                type="checkbox"
                checked={on}
                disabled={Boolean(busy)}
                onChange={() =>
                  void act(
                    "countries",
                    {
                      action: "set-countries",
                      countries: on
                        ? queue.countries.filter((c) => c !== country)
                        : [...queue.countries, country],
                    },
                    on ? `${country} retiré : plus de nouveaux clubs cherchés.` : `${country} ajouté : la recherche démarre dans l’heure.`,
                  )
                }
              />
              {country}
            </label>
          );
        })}
      </fieldset>
      <p className="adm-note">
        Le moteur cherche en continu, les nouveaux contacts d’abord : sites jamais vus, puis lecture plus
        profonde de ceux qui ont déjà donné des contacts. Les sites lus à fond sont seulement surveillés
        (chaque mois, tous les dix jours de juin à septembre, tous les jours s’ils publient des annonces). Ouvre la page source, vérifie que le numéro ou
        l’adresse est bien celui annoncé, puis valide : le contact part aussitôt dans l’app.
      </p>

      <details className="adm-sites">
        <summary>Sites suivis par le moteur ({total.toLocaleString("fr-FR")}{queue.sites?.agencies ? `, dont ${queue.sites.agencies} agence${queue.sites.agencies > 1 ? "s" : ""}` : ""})</summary>
        {adding ? (
          <form
            className="adm-form"
            onSubmit={async (e) => {
              e.preventDefault();
              if (await act("site", { action: "add-site", ...site }, "Site ajouté : il sera visité en priorité.")) {
                setSite({ name: "", region: "", site: "", kind: "club" });
                setAdding(false);
              }
            }}
          >
            <label className="adm-field is-wide">
              <span>Type de site</span>
              <select value={site.kind} onChange={(e) => setSite({ ...site, kind: e.target.value })}>
                <option value="club">Club</option>
                <option value="agency">Agence d’agents</option>
              </select>
            </label>
            <label className="adm-field">
              <span>{site.kind === "agency" ? "Nom de l’agence" : "Nom du club"}</span>
              <input value={site.name} onChange={(e) => setSite({ ...site, name: e.target.value })} maxLength={80} required />
            </label>
            <label className="adm-field">
              <span>Région</span>
              <input value={site.region} onChange={(e) => setSite({ ...site, region: e.target.value })} maxLength={60} required list="adm-review-regions" />
            </label>
            <label className="adm-field is-wide">
              <span>Adresse du site officiel</span>
              <input type="url" value={site.site} onChange={(e) => setSite({ ...site, site: e.target.value })} placeholder={site.kind === "agency" ? "https://www.monagence.fr" : "https://www.monclub.fr"} required />
            </label>
            <div className="adm-inline adm-wide">
              <button className="adm-btn is-small" disabled={busy === "site"}>
                {busy === "site" ? "Ajout…" : "Ajouter"}
              </button>
              <button type="button" className="adm-btn is-quiet is-small" onClick={() => setAdding(false)}>
                Annuler
              </button>
            </div>
            <datalist id="adm-review-regions">
              {regions.map((r) => (
                <option key={r} value={r} />
              ))}
            </datalist>
          </form>
        ) : (
          <button className="adm-btn is-quiet is-small" onClick={() => setAdding(true)}>
            <Plus size={16} aria-hidden="true" />
            Ajouter un site à explorer
          </button>
        )}
        <ul className="adm-site-list">
          {queue.clubs
            .filter((c) => c.status !== "listed")
            .slice(0, 300)
            .map((c) => (
            <li key={c.club_key}>
              <a href={c.site} target="_blank" rel="noreferrer noopener">
                {c.name}
              </a>
              <span className={`adm-status${c.status === "ok" ? " is-new" : c.status === "blocked" || c.status === "error" ? " is-off" : ""}`}>
                {statusWords[c.status]}
              </span>
              <small>
                {[
                  c.last_crawl && `visité le ${new Date(c.last_crawl).toLocaleDateString("fr-FR")}`,
                  c.pages ? `${c.pages} page${c.pages > 1 ? "s" : ""}` : "",
                  c.note,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </small>
            </li>
          ))}
        </ul>
        {total > 300 && (
          <p className="adm-note">Un extrait de 300 sites. Le moteur suit bien les {total.toLocaleString("fr-FR")}.</p>
        )}
      </details>
    </div>
  );
}

function FindingRow({
  finding: f,
  sort,
  busy,
  onAct,
}: {
  finding: QueueFinding;
  /** What the automatic sorting says of it, and why. */
  sort?: { bucket: FindingBucket; why: string };
  busy: string;
  onAct: (key: string, body: Record<string, unknown>, message: string) => Promise<boolean>;
}) {
  const [role, setRole] = useState(f.role_raw);
  const [name, setName] = useState(f.person_name);
  const result = preview(role, f.kind);
  const Icon = f.kind === "phone" ? Phone : Mail;
  return (
    <li className="adm-finding">
      <div className="adm-found">
        <Icon size={18} aria-hidden="true" />
        <div>
          <strong>{f.value}</strong>
          {sort && (
            <span className={`adm-status adm-bucket is-${sort.bucket}`} title={sort.why}>
              {bucketWords[sort.bucket]}
            </span>
          )}
          {sort && <span className="adm-bucket-why">{sort.why}</span>}
          {f.methods.includes("ia") && !f.methods.includes("accord") && <span className="adm-bucket-why">Relu par IA : à contrôler sur la page source.</span>}
          <span>
            {f.kind === "phone" ? (f.mobile ? "Mobile" : "Fixe") : "E-mail"} ·{" "}
            <a href={f.source_url} target="_blank" rel="noreferrer noopener">
              voir la page source
              <ExternalLink size={13} aria-hidden="true" />
            </a>
          </span>
        </div>
      </div>
      <label className="adm-field">
        <span>Fonction</span>
        <input
          value={role}
          onChange={(e) => setRole(e.target.value)}
          maxLength={120}
          placeholder="Contact du club"
          list="adm-usual-roles"
        />
        <small className={result ? "" : "is-bad"}>
          {result ? `Dans l’app : ${result}` : "Hors sujet pour un joueur : à rejeter."}
        </small>
      </label>
      <label className="adm-field">
        <span>Nom de la personne</span>
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} autoComplete="off" />
        <small>Montré seulement au joueur qui débloque.</small>
      </label>
      <div className="adm-inline">
        <button
          className="adm-btn is-small"
          disabled={Boolean(busy) || !result}
          onClick={() => void onAct(f.id, { action: "approve", id: f.id, role, name }, "Contact validé : il est en ligne.")}
        >
          <Check size={16} aria-hidden="true" />
          {busy === f.id ? "Validation…" : "Valider"}
        </button>
        <button
          className="adm-btn is-quiet is-small"
          disabled={Boolean(busy)}
          onClick={() => void onAct(`x:${f.id}`, { action: "reject", id: f.id }, "Rejeté : il ne sera plus proposé.")}
        >
          <X size={16} aria-hidden="true" />
          Rejeter
        </button>
      </div>
      <datalist id="adm-usual-roles">
        {usualRoles.map((r) => (
          <option key={r} value={r} />
        ))}
      </datalist>
    </li>
  );
}


/** Who must receive the legal information message, who received it, and the sending by selection. */
function NoticeBoard({
  board,
  busy,
  onSend,
}: {
  board: Queue["notices"];
  busy: boolean;
  onSend: (ids: string[]) => Promise<boolean>;
}) {
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [view, setView] = useState<"todo" | "club" | "done">("todo");
  const [shown, setShown] = useState(40);
  const rows = board?.rows ?? [];
  const open = (r: (typeof rows)[number]) => r.status === "todo" || r.status === "failed";
  const groups = {
    todo: rows.filter((r) => open(r) && !r.clubAddress),
    club: rows.filter((r) => open(r) && r.clubAddress),
    done: rows.filter((r) => !open(r)),
  };
  const list = groups[view];
  const toggle = (id: string) => {
    const next = new Set(picked);
    if (next.has(id)) next.delete(id);
    else if (next.size < 40) next.add(id);
    setPicked(next);
  };
  const label = { todo: "Personnes à informer", club: "Adresses de club", done: "Déjà traités" };
  return (
    <section className="adm-club adm-notices" aria-label="Information légale des contacts">
      <header>
        <div className="adm-line">
          <strong>Information légale des contacts</strong>
          <span>
            Une personne dont l’adresse e-mail est publiée doit recevoir une fois le message qui dit d’où vient son
            adresse et comment se retirer. Une adresse du club lui-même (contact@, secrétariat…) n’en a pas besoin,
            ni les {board?.phoneOnly ?? 0} contacts qui n’ont qu’un téléphone. Rien ne part sans ta sélection. Le tri
            est automatique : en cas de doute sur une adresse, envoie.
          </span>
        </div>
        <div className="adm-inline">
          {(Object.keys(groups) as (keyof typeof groups)[]).map((key) => (
            <button
              key={key}
              className={`adm-btn is-small ${view === key ? "" : "is-quiet"}`}
              aria-pressed={view === key}
              onClick={() => {
                setView(key);
                setShown(40);
              }}
            >
              {label[key]} · {groups[key].length}
            </button>
          ))}
        </div>
      </header>
      {!board?.ready && <p className="adm-note">L’envoi d’e-mails n’est pas configuré sur le serveur.</p>}
      {list.length === 0 ? (
        <p className="adm-note">Aucun contact dans cette liste.</p>
      ) : (
        <ul>
          {list.slice(0, shown).map((r) => (
            <li key={r.id} className="adm-finding">
              <label className="adm-found">
                {view !== "done" && (
                  <input
                    type="checkbox"
                    checked={picked.has(r.id)}
                    onChange={() => toggle(r.id)}
                    aria-label={`Sélectionner ${r.email}`}
                  />
                )}
                <div>
                  <strong>{r.email}</strong>
                  <span>
                    {[r.club, r.role].filter(Boolean).join(" · ")}
                    {r.status === "sent" && r.sentAt && ` · informé le ${new Date(r.sentAt).toLocaleDateString("fr-FR")}`}
                    {r.status === "removed" && " · s’est retiré"}
                    {r.status === "failed" && " · dernier envoi refusé, à réessayer"}
                  </span>
                </div>
              </label>
            </li>
          ))}
        </ul>
      )}
      {list.length > shown && (
        <button className="adm-btn is-quiet is-small" onClick={() => setShown(shown + 40)}>
          Afficher les suivants
        </button>
      )}
      {view !== "done" && list.length > 0 && (
        <div className="adm-inline adm-notices-bar">
          <button
            className="adm-btn is-quiet is-small"
            onClick={() => setPicked(new Set(list.slice(0, 40).map((r) => r.id)))}
          >
            Sélectionner les 40 premiers
          </button>
          <button className="adm-btn is-quiet is-small" disabled={!picked.size} onClick={() => setPicked(new Set())}>
            Tout désélectionner
          </button>
          <button
            className="adm-btn is-small"
            disabled={busy || !board?.ready || !picked.size}
            onClick={async () => {
              if (!window.confirm(`Envoyer le message d’information à ${picked.size} contact(s) ? L’envoi ne peut pas être annulé.`))
                return;
              if (await onSend([...picked])) setPicked(new Set());
            }}
          >
            <Mail size={16} aria-hidden="true" />
            Envoyer à la sélection ({picked.size})
          </button>
        </div>
      )}
    </section>
  );
}
