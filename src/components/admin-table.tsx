"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Download, ExternalLink, Upload } from "lucide-react";
import {
  AdminError,
  downloadTable,
  readTable,
  writeTable,
  type TableFilter,
  type TableImport,
  type TablePage,
  type TableRefusal,
  type TableRow,
} from "@/lib/admin-client";
import { classifyRole } from "@/lib/contact-rules";
import type { SheetView } from "@/lib/sheet-csv";

// Contacts as the lines of a spreadsheet, on a desk: what waits is answered yes or no, what is
// published is corrected in place. Nothing is sent before « Enregistrer ».

type Field = "club" | "country" | "role" | "name" | "value" | "level" | "category";
type Edit = Partial<Record<Field, string>>;
const AVIS = [
  { id: "all", label: "Tout ce qui est lu" },
  { id: "sure", label: "Sûr" },
  { id: "check", label: "À contrôler" },
  { id: "hold", label: "En réserve" },
  { id: "off", label: "Hors sujet" },
  { id: "unread", label: "Pas encore lu" },
] as const;
const AVIS_LABEL: Record<string, string> = { sure: "Sûr", check: "À contrôler", off: "Hors sujet", hold: "En réserve", unread: "Non lu" };
const columns: { field: Field; label: string; lockedWhenPending?: boolean }[] = [
  { field: "club", label: "Club", lockedWhenPending: true },
  { field: "country", label: "Pays", lockedWhenPending: true },
  { field: "role", label: "Fonction" },
  { field: "name", label: "Nom" },
  { field: "value", label: "Contact" },
  { field: "level", label: "Niveau" },
  { field: "category", label: "Catégorie" },
];
const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
};
const chunks = <T,>(list: T[], size: number) =>
  Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, i * size + size));
const plural = (n: number, one: string, many: string) => `${n.toLocaleString("fr-FR")} ${n > 1 ? many : one}`;

export function AdminTable({ query, onToast, onChanged }: { query: string; onToast: (message: string) => void; onChanged: () => void }) {
  const [view, setView] = useState<SheetView>("pending");
  const [avis, setAvis] = useState<string>("sure");
  const [online, setOnline] = useState("");
  const [country, setCountry] = useState("");
  const [page, setPage] = useState<TablePage | null>(null);
  const [failed, setFailed] = useState(false);
  const [edits, setEdits] = useState<Record<string, Edit>>({});
  const [answers, setAnswers] = useState<Record<string, boolean>>({});
  const [refusals, setRefusals] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [incoming, setIncoming] = useState<(TableImport & { file: string }) | null>(null);
  const picker = useRef<HTMLInputElement>(null);

  const filter: TableFilter = useMemo(() => ({ view, q: query.trim(), avis, country, online }), [view, query, avis, country, online]);
  const filterRef = useRef(filter);
  filterRef.current = filter;

  const reload = async (fresh = false) => {
    const next = await readTable(filterRef.current, 0, fresh);
    setPage(next);
    setFailed(false);
  };
  useEffect(() => {
    let active = true;
    const timer = setTimeout(
      () => {
        readTable(filter, 0)
          .then((next) => active && (setPage(next), setFailed(false)))
          .catch(() => active && setFailed(true));
      },
      page ? 300 : 0,
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter]);

  const clear = () => {
    setEdits({});
    setAnswers({});
    setRefusals({});
    setError("");
  };
  const edit = (row: TableRow, field: Field, value: string) =>
    setEdits((all) => {
      const next = { ...all[row.id], [field]: value };
      if (value === row[field]) delete next[field];
      const { [row.id]: _gone, ...rest } = all;
      return Object.keys(next).length ? { ...all, [row.id]: next } : rest;
    });
  const answer = (row: TableRow, yes: boolean) =>
    setAnswers((all) => {
      const { [row.id]: was, ...rest } = all;
      // Published: saying what the line already is, is no change. Pending: a second click takes the answer back.
      if (view === "published" ? yes === row.online : was === yes) return rest;
      return { ...all, [row.id]: yes };
    });

  const rows = page?.rows ?? [];
  const more = async () => {
    if (!page) return;
    setBusy("more");
    try {
      const next = await readTable(filter, page.rows.length);
      setPage({ ...next, rows: [...page.rows, ...next.rows] });
    } catch {
      setError("La suite n’a pas pu être lue. Réessaie.");
    } finally {
      setBusy("");
    }
  };

  // What will be sent: answers on what waits, or changed lines of what is published.
  const todo = useMemo(() => {
    if (view === "pending") return Object.entries(answers).map(([id, yes]) => ({ id, yes, ...(yes ? edits[id] : {}) }));
    const ids = new Set([...Object.keys(edits), ...Object.keys(answers)]);
    return [...ids].map((id) => ({ id, ...edits[id], ...(id in answers ? { online: answers[id] } : {}) }));
  }, [view, answers, edits]);
  const yesCount = view === "pending" ? Object.values(answers).filter(Boolean).length : 0;
  const waiting = view === "pending" ? Object.keys(edits).filter((id) => !(id in answers)).length : 0;

  const send = async (list: Record<string, unknown>[], action: "decide" | "save", label: string) => {
    setError("");
    const refused: TableRefusal[] = [];
    let done = 0;
    const parts = chunks(list, action === "decide" ? 15 : 25);
    try {
      let sent = 0;
      for (const part of parts) {
        sent += part.length;
        setBusy(`${label} ${sent}/${list.length}`);
        const out = await writeTable<{ approved?: number; rejected?: number; saved?: number; refused: TableRefusal[] }>({ action, rows: part });
        done += (out.approved ?? 0) + (out.rejected ?? 0) + (out.saved ?? 0);
        refused.push(...out.refused);
      }
    } catch (e) {
      setError(`${e instanceof AdminError ? e.message : "Une erreur est survenue."} ${done ? `${plural(done, "ligne a été enregistrée", "lignes ont été enregistrées")} avant l’arrêt.` : ""}`);
    }
    // What was refused stays on screen, with its answer and its changes, to be corrected.
    const kept = new Set(refused.map((r) => r.id));
    setRefusals(Object.fromEntries(refused.map((r) => [r.id, r.message])));
    setAnswers((all) => Object.fromEntries(Object.entries(all).filter(([id]) => kept.has(id))));
    setEdits((all) => Object.fromEntries(Object.entries(all).filter(([id]) => kept.has(id) || (action === "decide" && !list.some((l) => l.id === id)))));
    await reload(true).catch(() => {});
    setBusy("");
    onChanged();
    onToast(
      `${plural(done, "ligne enregistrée", "lignes enregistrées")}${refused.length ? `, ${plural(refused.length, "refusée", "refusées")} (voir en rouge)` : ""}.`,
    );
  };

  const exportCsv = async () => {
    setBusy("export");
    setError("");
    try {
      const blob = await downloadTable(filter);
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = `nextmoov-${view === "pending" ? "a-valider" : "publies"}-${new Date().toISOString().slice(0, 10)}.csv`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 5000);
    } catch (e) {
      setError(e instanceof AdminError ? e.message : "Le fichier n’a pas pu être préparé.");
    } finally {
      setBusy("");
    }
  };
  const readFile = async (file: File) => {
    setBusy("import");
    setError("");
    try {
      const bytes = await file.arrayBuffer();
      // Excel saves in the old Windows writing unless told otherwise.
      let csv: string;
      try {
        csv = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      } catch {
        csv = new TextDecoder("windows-1252").decode(bytes);
      }
      const read = await writeTable<TableImport>({ action: "import", view, csv });
      setIncoming({ ...read, file: file.name });
    } catch (e) {
      setError(e instanceof AdminError ? e.message : "Ce fichier n’a pas pu être lu.");
    } finally {
      setBusy("");
      if (picker.current) picker.current.value = "";
    }
  };

  if (failed && !page)
    return (
      <p className="adm-error" role="alert">
        Le tableau ne répond pas. Recharge la page dans un instant.
      </p>
    );
  if (!page) return <p className="adm-empty">Lecture du tableau…</p>;
  const c = page.counts;
  const working = busy !== "" && busy !== "more";

  return (
    <section className="adm-tb" aria-busy={working}>
      <div className="adm-tb-bar">
        <div className="adm-seg" role="group" aria-label="Lignes affichées">
          {(
            [
              ["pending", `À valider · ${c.pending.toLocaleString("fr-FR")}`],
              ["published", `Publiés · ${c.published.toLocaleString("fr-FR")}`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              className={view === id ? "is-on" : ""}
              aria-pressed={view === id}
              disabled={working}
              onClick={() => {
                if (id === view) return;
                if (todo.length && !window.confirm("Des réponses ne sont pas enregistrées. Les abandonner ?")) return;
                clear();
                setCountry("");
                setPage(null);
                setView(id);
              }}
            >
              {label}
            </button>
          ))}
        </div>
        {view === "pending" ? (
          <label className="adm-tb-pick">
            <span>Avis du tri</span>
            <select value={avis} onChange={(e) => setAvis(e.target.value)}>
              {AVIS.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label} ({(a.id === "all" ? c.pending : c[a.id]).toLocaleString("fr-FR")})
                </option>
              ))}
            </select>
          </label>
        ) : (
          <label className="adm-tb-pick">
            <span>En ligne</span>
            <select value={online} onChange={(e) => setOnline(e.target.value)}>
              <option value="">Tous ({c.published.toLocaleString("fr-FR")})</option>
              <option value="yes">Oui ({c.online.toLocaleString("fr-FR")})</option>
              <option value="no">Non, masqués ({(c.published - c.online).toLocaleString("fr-FR")})</option>
            </select>
          </label>
        )}
        <label className="adm-tb-pick">
          <span>Pays</span>
          <select value={country} onChange={(e) => setCountry(e.target.value)}>
            <option value="">Tous</option>
            {page.countries.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
        <span className="adm-tb-grow" />
        <button className="adm-btn is-quiet is-small" onClick={() => void exportCsv()} disabled={working}>
          <Download size={16} aria-hidden="true" />
          Exporter en CSV
        </button>
        <button className="adm-btn is-quiet is-small" onClick={() => picker.current?.click()} disabled={working}>
          <Upload size={16} aria-hidden="true" />
          Importer un CSV
        </button>
        <input ref={picker} type="file" accept=".csv,text/csv,text/plain" hidden onChange={(e) => e.target.files?.[0] && void readFile(e.target.files[0])} />
      </div>

      <p className="adm-tb-note">
        {plural(page.total, "ligne", "lignes")}
        {page.total > rows.length ? `, ${rows.length.toLocaleString("fr-FR")} affichées` : ""}.{" "}
        {view === "pending"
          ? "Corrige une case si besoin, réponds Oui ou Non, puis enregistre. Club et pays se corrigent une fois le contact publié."
          : "Clique dans une case pour la corriger. Club, pays et niveau valent pour toutes les lignes du club."}
      </p>
      {error && (
        <p className="adm-error" role="alert">
          {error}
        </p>
      )}

      {incoming && (
        <div className="adm-tb-import" role="region" aria-label="Fichier à importer">
          <h2>{incoming.file}</h2>
          <p>
            {plural(incoming.lines, "ligne lue", "lignes lues")} : <strong>{plural(incoming.changes.length, "à enregistrer", "à enregistrer")}</strong>,{" "}
            {incoming.untouched.toLocaleString("fr-FR")} sans changement
            {incoming.unknown ? `, ${plural(incoming.unknown, "ignorée (référence inconnue, en double ou déjà traitée)", "ignorées (référence inconnue, en double ou déjà traitée)")}` : ""}.
          </p>
          {incoming.preview.length > 0 && (
            <ul>
              {incoming.preview.map((p) => (
                <li key={p.line}>
                  <span>Ligne {p.line}</span>
                  <strong>{p.club}</strong>
                  <span>{p.what.join(" · ")}</span>
                </li>
              ))}
            </ul>
          )}
          {incoming.changes.length > incoming.preview.length && <p>… et {(incoming.changes.length - incoming.preview.length).toLocaleString("fr-FR")} autres.</p>}
          <div className="adm-tb-actions">
            <button className="adm-btn is-quiet is-small" onClick={() => setIncoming(null)} disabled={working}>
              Annuler
            </button>
            <button
              className="adm-btn is-small"
              disabled={working || !incoming.changes.length}
              onClick={() => {
                const list = incoming.changes;
                setIncoming(null);
                clear();
                void send(list, view === "pending" ? "decide" : "save", "Import");
              }}
            >
              Enregistrer {plural(incoming.changes.length, "ligne", "lignes")}
            </button>
          </div>
        </div>
      )}

      {rows.length === 0 ? (
        <p className="adm-empty">Aucune ligne ne correspond.</p>
      ) : (
        <div className="adm-tb-wrap">
          <table className="adm-tb-table">
            <thead>
              <tr>
                {columns.map((col) => (
                  <th key={col.field} scope="col" className={`is-${col.field}`}>
                    {col.label}
                  </th>
                ))}
                <th scope="col" className="is-source">
                  Source
                </th>
                {view === "pending" && (
                  <th scope="col" className="is-avis">
                    Avis
                  </th>
                )}
                <th scope="col" className="is-answer">
                  {view === "pending" ? "Valider" : "En ligne"}
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const mine = edits[row.id] ?? {};
                const said = view === "pending" ? answers[row.id] : (answers[row.id] ?? row.online);
                const role = mine.role ?? row.role;
                // What players will read: the function goes through the fixed labels of the app.
                const kind = view === "pending" ? classifyRole(role || "club") : undefined;
                const links = [...row.sources, ...(row.site && !row.sources.some((s) => hostOf(s) === hostOf(row.site)) ? [row.site] : [])];
                return (
                  <tr key={row.id} className={`${refusals[row.id] ? "is-refused" : ""} ${said === true && view === "pending" ? "is-yes" : ""} ${said === false ? "is-no" : ""}`}>
                    {columns.map((col) => {
                      const locked = view === "pending" && col.lockedWhenPending;
                      const value = mine[col.field] ?? row[col.field];
                      return (
                        <td key={col.field} className={`is-${col.field} ${col.field in mine ? "is-edited" : ""}`}>
                          {locked ? (
                            <span title={value}>{value}</span>
                          ) : (
                            <input
                              value={value}
                              aria-label={`${col.label}, ${row.club}`}
                              title={value}
                              disabled={working}
                              inputMode={col.field === "value" && row.kind === "phone" ? "tel" : undefined}
                              onChange={(e) => edit(row, col.field, e.target.value)}
                            />
                          )}
                          {col.field === "role" && kind === null && <small className="is-warn">Hors sujet : ne sera pas publié</small>}
                          {col.field === "role" && kind && kind.role !== role && <small>Publié comme « {kind.role} »</small>}
                          {col.field === "club" && refusals[row.id] && (
                            <small className="is-warn" role="alert">
                              {refusals[row.id]}
                            </small>
                          )}
                        </td>
                      );
                    })}
                    <td className="is-source">
                      {links.length === 0 && <span className="is-none">Aucune</span>}
                      {links.map((s) =>
                        hostOf(s) ? (
                          <a key={s} href={s} target="_blank" rel="noopener noreferrer nofollow" title={s}>
                            <ExternalLink size={13} aria-hidden="true" />
                            {hostOf(s)}
                          </a>
                        ) : (
                          <span key={s} title={s}>
                            {s}
                          </span>
                        ),
                      )}
                    </td>
                    {view === "pending" && (
                      <td className="is-avis">
                        <span className={`adm-tb-avis is-${row.avis}`} title={row.why}>
                          {AVIS_LABEL[row.avis] ?? ""}
                        </span>
                      </td>
                    )}
                    <td className="is-answer">
                      <div className="adm-tb-yn" role="group" aria-label={`${view === "pending" ? "Valider" : "En ligne"}, ${row.club}, ${row.role}`}>
                        <button className={said === true ? "is-on is-yes" : ""} aria-pressed={said === true} disabled={working} onClick={() => answer(row, true)}>
                          Oui
                        </button>
                        <button className={said === false ? "is-on is-no" : ""} aria-pressed={said === false} disabled={working} onClick={() => answer(row, false)}>
                          Non
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {page.total > rows.length && (
        <button className="adm-btn is-quiet adm-tb-more" onClick={() => void more()} disabled={busy !== ""}>
          {busy === "more" ? "Lecture…" : `Afficher 100 lignes de plus (${(page.total - rows.length).toLocaleString("fr-FR")} restantes)`}
        </button>
      )}

      {(todo.length > 0 || waiting > 0 || working) && (
        <div className="adm-tb-save" role="status">
          <p>
            {working
              ? busy === "export"
                ? "Préparation du fichier…"
                : busy === "import"
                  ? "Lecture du fichier…"
                  : `${busy}…`
              : view === "pending"
                ? `${plural(todo.length, "réponse", "réponses")} : ${yesCount} oui, ${todo.length - yesCount} non.${waiting ? ` ${plural(waiting, "ligne corrigée attend", "lignes corrigées attendent")} un Oui ou un Non.` : ""}`
                : `${plural(todo.length, "ligne modifiée", "lignes modifiées")}.`}
          </p>
          {view === "pending" && !working && (
            <button
              className="adm-btn is-quiet is-small"
              onClick={() => setAnswers((all) => ({ ...Object.fromEntries(rows.filter((r) => !(r.id in all)).map((r) => [r.id, true])), ...all }))}
            >
              Oui pour les {rows.length} lignes affichées
            </button>
          )}
          <button className="adm-btn is-quiet is-small" onClick={clear} disabled={working}>
            Tout annuler
          </button>
          <button className="adm-btn is-small" disabled={working || !todo.length} onClick={() => void send(todo, view === "pending" ? "decide" : "save", "Enregistrement")}>
            Enregistrer
          </button>
        </div>
      )}
      {view === "pending" && todo.length === 0 && waiting === 0 && !working && rows.length > 0 && (
        <button
          className="adm-btn is-quiet is-small adm-tb-all"
          onClick={() => setAnswers(Object.fromEntries(rows.map((r) => [r.id, true])))}
        >
          Répondre Oui aux {rows.length} lignes affichées
        </button>
      )}
    </section>
  );
}
