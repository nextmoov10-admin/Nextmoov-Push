"use client";

// The « Trafic » tab of /admin: how many people came, from where, and how far they went.
import { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw } from "lucide-react";
import { AdminError, readTraffic, type TrafficDay } from "@/lib/admin-client";

const whole = new Intl.NumberFormat("fr-FR");
const spans = [
  { id: "7", label: "7 jours", days: 7 },
  { id: "30", label: "30 jours", days: 30 },
  { id: "90", label: "3 mois", days: 90 },
  { id: "365", label: "12 mois", days: 365 },
] as const;
const steps = [
  { id: "vente", label: "Page de vente" },
  { id: "parcours", label: "Recherche d’un club" },
  { id: "acces", label: "Choix de l’abonnement" },
  { id: "compte", label: "Création du compte" },
  { id: "paye", label: "Paiement confirmé" },
];
const pageNames: Record<string, string> = {
  "/": "Page de vente",
  "/decouvrir/": "Recherche d’un club",
  "/connexion/": "Connexion et inscription",
  "/app/": "Espace membre",
  "/bienvenue/": "Bienvenue (après paiement)",
  "/conditions/": "Conditions générales",
  "/confidentialite/": "Confidentialité",
  "/mentions-legales/": "Mentions légales",
  "/personnes-referencees/": "Personnes référencées",
  "/parent/": "Paiement par un parent",
};

/** Every day of the period, measured or not, oldest first. */
function window(days: TrafficDay[], count: number, shift = 0): TrafficDay[] {
  const byDay = new Map(days.map((d) => [d.day, d]));
  const out: TrafficDay[] = [];
  for (let i = count - 1 + shift; i >= shift; i--) {
    const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date(Date.now() - i * 86_400_000));
    out.push(byDay.get(day) ?? { day, views: 0, visitors: 0, sources: {}, pages: {}, campaigns: {}, steps: {} });
  }
  return out;
}
const total = (days: TrafficDay[], pick: (d: TrafficDay) => number) => days.reduce((n, d) => n + pick(d), 0);
function tally(days: TrafficDay[], pick: (d: TrafficDay) => Record<string, number>) {
  const sum = new Map<string, number>();
  for (const d of days) for (const [key, n] of Object.entries(pick(d))) sum.set(key, (sum.get(key) ?? 0) + n);
  return [...sum.entries()].sort((a, b) => b[1] - a[1]);
}

function Trend({ now, was }: { now: number; was: number }) {
  if (!now && !was) return null;
  const change = was ? Math.round(((now - was) / was) * 100) : null;
  return (
    <em className={change === null || change >= 0 ? "is-up" : "is-down"}>
      {change === null ? "nouveau" : `${change > 0 ? "+" : ""}${change} %`}
      <span className="adm-sr"> par rapport à la période précédente</span>
    </em>
  );
}

/** A ranked list with a bar behind each line and its share of the whole. */
function Ranking({ title, rows, empty, name }: { title: string; rows: [string, number][]; empty: string; name?: (key: string) => string }) {
  const max = Math.max(1, ...rows.map(([, n]) => n));
  const all = rows.reduce((n, [, v]) => n + v, 0);
  return (
    <section className="adm-top-list">
      <h3>{title}</h3>
      {rows.length ? (
        <ol>
          {rows.slice(0, 10).map(([key, n]) => (
            <li key={key}>
              <i style={{ width: `${(n / max) * 100}%` }} aria-hidden="true" />
              <span>{name ? name(key) : key}</span>
              <b>
                {whole.format(n)}
                <small> · {Math.round((n / all) * 100)} %</small>
              </b>
            </li>
          ))}
        </ol>
      ) : (
        <p className="adm-note">{empty}</p>
      )}
    </section>
  );
}

export function AdminTraffic() {
  const [days, setDays] = useState<TrafficDay[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [span, setSpan] = useState<(typeof spans)[number]["id"]>("30");
  const [on, setOn] = useState<number | null>(null);

  const load = useCallback(async () => {
    setBusy(true);
    setError("");
    try {
      setDays((await readTraffic()).days);
    } catch (e) {
      setError(e instanceof AdminError ? e.message : "Le service ne répond pas. Réessaie dans un instant.");
    } finally {
      setBusy(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const count = spans.find((s) => s.id === span)!.days;
  const period = useMemo(() => window(days ?? [], count), [days, count]);
  const before = useMemo(() => window(days ?? [], count, count), [days, count]);

  if (!days)
    return error ? (
      <div className="adm-empty" role="alert">
        <p>{error}</p>
        <button className="adm-btn is-quiet is-small" onClick={() => void load()}>
          Réessayer
        </button>
      </div>
    ) : (
      <p className="adm-empty" role="status">
        Chargement du trafic…
      </p>
    );

  const visitors = total(period, (d) => d.visitors);
  const views = total(period, (d) => d.views);
  const sources = tally(period, (d) => d.sources);
  const reached = new Map(tally(period, (d) => d.steps));
  const top = reached.get("vente") || Math.max(1, ...steps.map((s) => reached.get(s.id) ?? 0));
  const paid = reached.get("paye") ?? 0;
  // A bar per day up to a month, per week beyond: never more bars than can be read.
  const size = count > 31 ? 7 : 1;
  const bars: { label: string; value: number }[] = [];
  for (let i = 0; i < period.length; i += size) {
    const chunk = period.slice(i, i + size);
    const first = new Date(`${chunk[0].day}T12:00:00Z`).toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });
    bars.push({ label: size > 1 ? `sem. du ${first}` : first, value: total(chunk, (d) => d.visitors) });
  }
  const max = Math.max(1, ...bars.map((b) => b.value));
  const every = Math.max(1, Math.ceil(bars.length / 6));
  const measured = days.some((d) => d.views > 0);

  return (
    <div className="adm-dash">
      <div className="adm-dash-head">
        <div className="adm-seg" role="group" aria-label="Période">
          {spans.map((s) => (
            <button key={s.id} aria-pressed={span === s.id} onClick={() => setSpan(s.id)}>
              {s.label}
            </button>
          ))}
        </div>
        <button className="adm-btn is-quiet is-small" disabled={busy} onClick={() => void load()}>
          <RefreshCw size={16} aria-hidden="true" />
          {busy ? "Mise à jour…" : "Mettre à jour"}
        </button>
      </div>
      {!measured && (
        <p className="adm-warn" role="note">
          La mesure vient de commencer : les chiffres se remplissent à partir des prochaines visites du site.
        </p>
      )}
      <dl className="adm-tiles">
        <div className="adm-tile">
          <dt>Visiteurs</dt>
          <dd>
            {whole.format(visitors)}
            <Trend now={visitors} was={total(before, (d) => d.visitors)} />
          </dd>
          <dd className="adm-tile-hint">personnes différentes par jour, additionnées sur la période</dd>
        </div>
        <div className="adm-tile">
          <dt>Pages vues</dt>
          <dd>
            {whole.format(views)}
            <Trend now={views} was={total(before, (d) => d.views)} />
          </dd>
          <dd className="adm-tile-hint">{visitors ? `${(views / visitors).toFixed(1).replace(".", ",")} pages par visiteur` : "aucune visite sur la période"}</dd>
        </div>
        <div className="adm-tile">
          <dt>Première source</dt>
          <dd>{sources[0]?.[0] ?? "—"}</dd>
          <dd className="adm-tile-hint">
            {sources[0] ? `${whole.format(sources[0][1])} visites, ${Math.round((sources[0][1] / sources.reduce((n, [, v]) => n + v, 0)) * 100)} % du total` : "pas encore de visite"}
          </dd>
        </div>
        <div className="adm-tile">
          <dt>Paiements confirmés</dt>
          <dd>{whole.format(paid)}</dd>
          <dd className="adm-tile-hint">
            {reached.get("vente") ? `${((paid / reached.get("vente")!) * 100).toFixed(1).replace(".", ",")} % des visiteurs de la page de vente` : "visiteurs arrivés sur la page de bienvenue"}
          </dd>
        </div>
      </dl>

      <figure className="adm-chart">
        <figcaption>
          <strong>Visiteurs par {size > 1 ? "semaine" : "jour"}</strong>
          <span>{on === null ? `${whole.format(visitors)} sur la période` : `${bars[on].label} : ${whole.format(bars[on].value)}`}</span>
        </figcaption>
        <div className="adm-chart-plot" onMouseLeave={() => setOn(null)}>
          <span className="adm-chart-max" aria-hidden="true">
            {whole.format(max)}
          </span>
          <div className="adm-chart-bars" aria-hidden="true">
            {bars.map((b, i) => (
              <button key={b.label} type="button" tabIndex={-1} className={on === i ? "is-on" : ""} onMouseEnter={() => setOn(i)} onClick={() => setOn(i)}>
                <i style={{ height: `${b.value ? Math.max(2, (b.value / max) * 100) : 0}%` }} />
              </button>
            ))}
          </div>
          <div className="adm-chart-axis" aria-hidden="true">
            {bars.map((b, i) => (
              <span key={b.label}>{i % every === 0 ? b.label.replace("sem. du ", "") : ""}</span>
            ))}
          </div>
        </div>
        <table className="adm-sr">
          <caption>Visiteurs par {size > 1 ? "semaine" : "jour"}</caption>
          <tbody>
            {bars.map((b) => (
              <tr key={b.label}>
                <th scope="row">{b.label}</th>
                <td>{whole.format(b.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </figure>

      <div className="adm-tops">
        <Ranking title="D’où viennent les visiteurs" rows={sources} empty="Aucune visite sur la période." />
        <Ranking
          title="Pages les plus vues"
          rows={tally(period, (d) => d.pages)}
          name={(path) => pageNames[path] ?? path}
          empty="Aucune page vue sur la période."
        />
        <Ranking title="Campagnes" rows={tally(period, (d) => d.campaigns)} empty="Aucun lien de campagne suivi. Voir l’aide ci-dessous." />
      </div>

      <section className="adm-funnel" aria-labelledby="funnel-title">
        <h3 id="funnel-title">Du premier clic au paiement</h3>
        <ol>
          {steps.map((s) => {
            const n = reached.get(s.id) ?? 0;
            return (
              <li key={s.id}>
                <span>{s.label}</span>
                <i aria-hidden="true">
                  <b style={{ width: `${Math.min(100, (n / top) * 100)}%` }} />
                </i>
                <strong>{whole.format(n)}</strong>
                <small>{reached.get("vente") ? `${Math.round((n / reached.get("vente")!) * 100)} %` : ""}</small>
              </li>
            );
          })}
        </ol>
        <p className="adm-note">Visiteurs différents arrivés à chaque étape, par jour. Le pourcentage se lit par rapport à la page de vente.</p>
      </section>

      <details className="adm-help">
        <summary>Savoir précisément d’où vient un lien</summary>
        <p>
          Un lien posté sur Instagram ou TikTok arrive souvent sans indiquer d’où il vient. Ajoute une étiquette à la fin de l’adresse que tu
          partages, et la visite sera rangée dans la bonne source et la bonne campagne :
        </p>
        <p>
          <code>https://nextmoov.fr/?utm_source=instagram&amp;utm_campaign=lancement</code>
        </p>
        <p>
          <code>utm_source</code> dit d’où vient le lien (instagram, tiktok, youtube, email…), <code>utm_campaign</code> le nom que tu donnes à
          l’opération.
        </p>
        <p>
          La mesure se fait sans cookie et sans rien garder sur les personnes : seulement des compteurs par jour. Les visiteurs qui refusent le
          suivi dans leur navigateur ne sont pas comptés, ni les robots, ni l’administration.
        </p>
      </details>
    </div>
  );
}
