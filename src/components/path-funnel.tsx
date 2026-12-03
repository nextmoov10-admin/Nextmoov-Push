"use client";

import { ArrowLeft, ChevronRight, Mail, Search } from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import type { User } from "@supabase/supabase-js";
import { clubs, type Club } from "@/lib/catalogue";
import { clubTier, clubTierLabels, type ClubTier } from "@/lib/club-tiers";
import { clubCategories, clubContacts, clubCountry, clubPlace } from "@/lib/network";
import { savePathIntent } from "@/lib/path-intent";
import { cachedPrefill, isParentVisit, loadPrefill, readAttrib } from "@/lib/attribution";
import { authError, getSupabase } from "@/lib/supabase";
import { Crest } from "./path-finder";

/**
 * The way in from the sales page: two quick questions, a free account in one tap,
 * the rest of the questions, then the clubs that match. The paywall comes after,
 * when the player opens a contact in one of those clubs.
 */

export type FunnelAnswers = {
  target: "" | ClubTier;
  level: string;
  position: string;
  category: string;
  region: string;
  goal: string;
};
const empty: FunnelAnswers = { target: "", level: "", position: "", category: "", region: "", goal: "" };
const key = "nextmove.path.funnel";
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const ANYWHERE = "Peu importe";

export function readFunnel(): FunnelAnswers {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? "null") as (FunnelAnswers & { at?: number }) | null;
    if (!saved || Date.now() - (saved.at ?? 0) > MAX_AGE_MS) return { ...empty };
    const out = { ...empty };
    for (const k of Object.keys(empty) as (keyof FunnelAnswers)[]) {
      const v = saved[k];
      if (typeof v === "string") (out as Record<string, string>)[k] = v.slice(0, 60);
    }
    if (!["", "regional", "national", "etranger"].includes(out.target)) out.target = "";
    return out;
  } catch {
    return { ...empty };
  }
}
function saveFunnel(a: FunnelAnswers) {
  try {
    localStorage.setItem(key, JSON.stringify({ ...a, at: Date.now() }));
  } catch {}
}

type Question = { id: keyof FunnelAnswers; title: string; lead?: string; options: { value: string; label: string }[] };

const plainOptions = (list: readonly string[]) => list.map((v) => ({ value: v, label: v }));
const categories = ["U14", "U15", "U16", "U17", "U18", "U19", "Seniors"];

/** The clubs that match the answers given so far; a filter that would leave nothing is let go. */
export function matchClubs(a: FunnelAnswers): Club[] & { byCategory?: boolean; byRegion?: boolean } {
  const withStaff = clubs.filter((c) => c.kind !== "agency" && clubContacts(c.id).length > 0);
  let byCategory = false;
  let byRegion = false;
  let list = a.target ? withStaff.filter((c) => clubTier(c) === a.target) : withStaff;
  if (a.category) {
    const narrowed = list.filter((c) => clubCategories(c).includes(a.category));
    if (narrowed.length >= 6) {
      list = narrowed;
      byCategory = true;
    }
  }
  if (a.region && a.region !== ANYWHERE) {
    const narrowed = list.filter((c) => (a.target === "etranger" ? clubCountry(c) : c.region) === a.region);
    if (narrowed.length > 0) {
      list = narrowed;
      byRegion = true;
    }
  }
  return Object.assign(list.sort(
    (x, y) =>
      Number(Boolean(y.logo)) - Number(Boolean(x.logo)) ||
      clubContacts(y.id).length - clubContacts(x.id).length ||
      x.name.localeCompare(y.name, "fr"),
  ), { byCategory, byRegion });
}

/** Where the clubs of the level aimed at are: French regions, or countries abroad, the biggest first. */
function placesFor(target: FunnelAnswers["target"]) {
  const count = new Map<string, number>();
  for (const c of clubs) {
    if (c.kind === "agency" || (target && clubTier(c) !== target)) continue;
    const place = target === "etranger" ? clubCountry(c) : c.region;
    if (!place || place === "France") continue;
    count.set(place, (count.get(place) ?? 0) + 1);
  }
  return [...count.entries()].sort((a, b) => b[1] - a[1]).map(([p]) => p);
}

/**
 * Who reads the path: the player (tu), or a parent sent by the PERFMASTER parents page (vous, about their son).
 * Same questions, same answers, same clubs: only the words change.
 */
type Voice = "player" | "parent";
/** « 1 club national », « 60 clubs nationaux », « 12 clubs étrangers ». */
const tierWord = (tier: "regional" | "national" | "etranger", plural: boolean) =>
  plural ? { regional: "régionaux", national: "nationaux", etranger: "étrangers" }[tier] : clubTierLabels[tier].toLowerCase();
const say = (voice: Voice, player: string, parent: string) => (voice === "parent" ? parent : player);

function questionsBefore(voice: Voice): Question[] {
  return [
    {
      id: "target",
      title: say(voice, "Tu vises quel niveau ?", "Quel niveau visez-vous pour votre fils ?"),
      lead: say(voice, "On te prépare une sélection de clubs à ce niveau-là.", "On vous prépare une sélection de clubs à ce niveau-là."),
      options: (["regional", "national", "etranger"] as const).map((t) => ({ value: t, label: clubTierLabels[t] })),
    },
    {
      id: "level",
      title: say(voice, "Tu joues à quel niveau aujourd’hui ?", "À quel niveau joue-t-il aujourd’hui ?"),
      options: plainOptions(["District", "Départemental", "Régional", "National"]),
    },
  ];
}
function questionsAfter(a: FunnelAnswers, voice: Voice): Question[] {
  return [
    {
      id: "position",
      title: say(voice, "Tu joues à quel poste ?", "À quel poste joue-t-il ?"),
      options: plainOptions(["Gardien", "Défenseur", "Milieu", "Attaquant"]),
    },
    {
      id: "category",
      title: say(voice, "Ta catégorie la saison prochaine ?", "Sa catégorie la saison prochaine ?"),
      options: plainOptions(categories),
    },
    {
      id: "region",
      title: a.target === "etranger" ? "Dans quel pays ?" : "Dans quelle région ?",
      lead: say(voice, "Prêt à bouger ? Choisis « Peu importe ».", "Il est prêt à bouger ? Choisissez « Peu importe »."),
      options: plainOptions([ANYWHERE, ...placesFor(a.target)]),
    },
    {
      id: "goal",
      title: say(voice, "Tu veux signer quand ?", "Il veut signer quand ?"),
      options: plainOptions(["La saison prochaine", "Dès cette saison", "Je me renseigne"]),
    },
  ];
}

export function PathFunnel({ onPick, onBrowse }: { onPick: (club: string) => void; onBrowse: (query?: string) => void }) {
  const [answers, setAnswers] = useState<FunnelAnswers>(empty);
  const [user, setUser] = useState<User | null>(null);
  const [checked, setChecked] = useState(false);
  const [shown, setShown] = useState(24);
  const [preparing, setPreparing] = useState(false);
  const [voice, setVoice] = useState<Voice>("player");

  useEffect(() => {
    // Answers from this device, or carried in the link of the sign-in e-mail when it opens elsewhere.
    const saved = readFunnel();
    const p = new URLSearchParams(window.location.search);
    const tier = p.get("niveau");
    if (tier === "regional" || tier === "national" || tier === "etranger") saved.target = saved.target || tier;
    const level = p.get("joue");
    if (level && !saved.level) saved.level = level.slice(0, 40);
    setAnswers(saved);
    saveFunnel(saved);
    if (isParentVisit()) setVoice("parent");
    const client = getSupabase();
    if (!client) return setChecked(true);
    const { data } = client.auth.onAuthStateChange((_e, session) => {
      setUser(session?.user ?? null);
      setChecked(true);
      if (session) keepOrigin(session.access_token, session.user.id);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const before = questionsBefore(voice);
  const after = questionsAfter(answers, voice);
  const forWhom = say(voice, "pour toi", "pour votre fils");
  const askedBefore = before.find((q) => !answers[q.id]);
  const askedAfter = after.find((q) => !answers[q.id]);
  const matched = useMemo(() => matchClubs(answers), [answers]);
  const total = before.length + after.length;
  const done = [...before, ...after].filter((q) => answers[q.id]).length;

  const set = (id: keyof FunnelAnswers, value: string) => {
    const next = { ...answers, [id]: value };
    setAnswers(next);
    saveFunnel(next);
    window.scrollTo(0, 0);
    if (after.every((q) => next[q.id]) && before.every((q) => next[q.id])) {
      // The answers follow the player into the app, as on the old path.
      savePathIntent({ category: next.category, club: "", contact: "", position: next.position, level: next.level, goal: next.goal });
      setPreparing(true);
      setTimeout(() => setPreparing(false), 1400);
    }
  };
  const previous = () => {
    const answered = [...before, ...after].filter((q) => answers[q.id]);
    const last = answered[answered.length - 1];
    if (last) set(last.id, "");
  };

  if (!checked) return <section className="pw-narrow" aria-busy="true" />;

  const progress = (
    <div className="pf-progress" aria-hidden="true">
      <span style={{ width: `${Math.round((done / total) * 100)}%` }} />
    </div>
  );
  const backButton = done > 0 && (
    <button className="pw-back" onClick={previous}>
      <ArrowLeft size={16} aria-hidden="true" />
      Question précédente
    </button>
  );

  // Always a way out: a player who knows what they want searches the clubs themselves.
  const exit = (
    <button className="pf-exit" onClick={() => onBrowse()}>
      <Search size={15} aria-hidden="true" />
      Chercher un club moi-même
    </button>
  );
  if (askedBefore === before[0])
    return (
      <Ask q={askedBefore} answers={answers} onAnswer={set} top={progress} back={backButton}>
        <SearchYourself onSearch={onBrowse} voice={voice} />
      </Ask>
    );
  if (askedBefore) return <Ask q={askedBefore} answers={answers} onAnswer={set} top={progress} back={backButton}>{exit}</Ask>;
  if (!user) return <SignUp answers={answers} matched={matched.length} top={progress} back={backButton} exit={exit} voice={voice} />;
  if (askedAfter)
    return (
      <Ask
        q={askedAfter}
        answers={answers}
        onAnswer={set}
        top={progress}
        back={backButton}
        note={`${matched.length} club${matched.length > 1 ? "s" : ""} ${forWhom}`}
      >
        {exit}
      </Ask>
    );
  if (preparing)
    return (
      <section className="pw-narrow pf-preparing" aria-live="polite">
        <span className="pf-spinner" aria-hidden="true" />
        <h1>{say(voice, "On prépare ta sélection…", "On prépare sa sélection…")}</h1>
        <p className="pw-lead">
          {say(voice, "Des clubs à ton niveau, dans ta catégorie et ta zone.", "Des clubs à son niveau, dans sa catégorie et sa zone.")}
        </p>
      </section>
    );

  const level = clubTierLabels[answers.target || "regional"].toLowerCase();
  // Only what really narrowed the list is said: a filter let go to keep clubs on screen is not claimed.
  const where = matched.byRegion ? ` · ${answers.region}` : "";
  return (
    <section aria-labelledby="pw-title">
      <p className="pw-count">{say(voice, "Ta sélection", "Sa sélection")}</p>
      <h1 id="pw-title">
        {matched.length} club{matched.length > 1 ? "s" : ""} {forWhom}
      </h1>
      <p className="pw-lead">
        Niveau {level}
        {matched.byCategory ? ` · ${answers.category}` : ""}
        {where}. {say(voice, "Choisis un club pour voir qui y recrute.", "Choisissez un club pour voir qui y recrute.")}
      </p>
      <ul className="pw-grid">
        {matched.slice(0, shown).map((c) => {
          const count = clubContacts(c.id).length;
          return (
            <li key={c.id}>
              <button onClick={() => onPick(c.id)}>
                <Crest club={c} size="is-big" />
                <strong>{c.name}</strong>
                <small>{clubPlace(c)}</small>
                <em>
                  {count} contact{count > 1 ? "s" : ""}
                  <ChevronRight size={16} aria-hidden="true" />
                </em>
              </button>
            </li>
          );
        })}
      </ul>
      {matched.length > shown && (
        <button className="pw-more" onClick={() => setShown((n) => n + 24)}>
          Afficher plus de clubs
        </button>
      )}
      <div className="pf-after">
        <button className="pw-more" onClick={() => onBrowse()}>
          Chercher dans tous les clubs
        </button>
        <button
          className="pw-more"
          onClick={() => {
            const reset = { ...empty };
            setAnswers(reset);
            saveFunnel(reset);
          }}
        >
          Refaire mes réponses
        </button>
      </div>
    </section>
  );
}

function Ask({
  q,
  answers,
  onAnswer,
  top,
  back,
  note,
  children,
}: {
  q: Question;
  answers: FunnelAnswers;
  onAnswer: (id: keyof FunnelAnswers, value: string) => void;
  top: React.ReactNode;
  back: React.ReactNode;
  note?: string;
  children?: React.ReactNode;
}) {
  return (
    <section aria-labelledby="pw-title" className="pw-narrow">
      {top}
      {back}
      {note && <p className="pf-note">{note}</p>}
      <h1 id="pw-title">{q.title}</h1>
      {q.lead && <p className="pw-lead">{q.lead}</p>}
      <div className={`pw-options ${q.options.length > 6 ? "pf-many" : ""}`} key={q.id}>
        {q.options.map((o) => (
          <button key={o.value} aria-pressed={answers[q.id] === o.value} onClick={() => onAnswer(q.id, o.value)}>
            {o.label}
            <ChevronRight size={18} aria-hidden="true" />
          </button>
        ))}
      </div>
      {children}
    </section>
  );
}

/** For the player who already knows: a club, a city or a region, then the whole list with its filters. */
function SearchYourself({ onSearch, voice }: { onSearch: (query?: string) => void; voice: Voice }) {
  const [query, setQuery] = useState("");
  return (
    <div className="pf-self">
      <p>{say(voice, "Tu sais déjà quel club tu veux ?", "Vous savez déjà quel club vous visez ?")}</p>
      <form
        className="pw-search"
        onSubmit={(e) => {
          e.preventDefault();
          onSearch(query.trim());
        }}
      >
        <Search size={18} aria-hidden="true" />
        <label className="pw-sr" htmlFor="pf-q">
          Chercher un club, une ville, une région
        </label>
        <input id="pf-q" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Un club, une ville, une région" autoComplete="off" />
      </form>
      <button className="pf-exit" onClick={() => onSearch()}>
        Voir tous les clubs, par niveau et catégorie
        <ChevronRight size={15} aria-hidden="true" />
      </button>
    </div>
  );
}

/** The free account, in one tap with Google (or Apple) when it is switched on, or with an e-mail link. */
/**
 * Signed in on the path (back from Google or from the e-mail link): the account is confirmed.
 * The server keeps where the player came from and reports the sign-up, once per account and device.
 */
function keepOrigin(token: string, userId: string) {
  const flag = `nm_attrib_kept:${userId}`;
  try {
    if (window.localStorage.getItem(flag)) return;
    window.localStorage.setItem(flag, "1");
  } catch {
    // Private mode: the server and PERFMASTER still count the sign-up only once.
  }
  void fetch("/api/path/attribution/", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
    body: JSON.stringify({ attrib: readAttrib(), prenom: cachedPrefill()?.prenom }),
    keepalive: true,
  }).catch(() => {});
}

function SignUp({
  answers,
  matched,
  top,
  back,
  exit,
  voice,
}: {
  answers: FunnelAnswers;
  matched: number;
  top: React.ReactNode;
  back: React.ReactNode;
  exit: React.ReactNode;
  voice: Voice;
}) {
  const [providers, setProviders] = useState<{ google: boolean; apple: boolean }>({ google: false, apple: false });
  const [email, setEmail] = useState("");
  // An address PERFMASTER already has: filled in, the player only confirms it.
  const [prefilled, setPrefilled] = useState(false);
  useEffect(() => {
    let live = true;
    void loadPrefill().then((found) => {
      if (!live || !found.email) return;
      setEmail((current) => {
        if (current) return current;
        setPrefilled(true);
        return found.email!;
      });
    });
    return () => {
      live = false;
    };
  }, []);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    // Only the buttons the sign-in service accepts are shown: one switched on there appears here by itself.
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const apikey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (!url || !apikey) return;
    fetch(`${url}/auth/v1/settings`, { headers: { apikey } })
      .then((r) => r.json())
      .then((s: { external?: Record<string, boolean> }) => setProviders({ google: Boolean(s.external?.google), apple: Boolean(s.external?.apple) }))
      .catch(() => {});
  }, []);

  // Back on the questions after signing in; the answers ride along in case the e-mail opens on another device.
  const comeBack = () => {
    const p = new URLSearchParams({ etape: "parcours" });
    if (answers.target) p.set("niveau", answers.target);
    if (answers.level) p.set("joue", answers.level);
    return `${window.location.origin}/decouvrir/?${p}`;
  };

  const withProvider = async (provider: "google" | "apple") => {
    const client = getSupabase();
    if (!client) return;
    setError("");
    setBusy(true);
    const { error: failed } = await client.auth.signInWithOAuth({ provider, options: { redirectTo: comeBack() } });
    if (failed) {
      setError(authError(failed));
      setBusy(false);
    }
  };

  const withEmail = async (event: FormEvent) => {
    event.preventDefault();
    const address = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(address)) return setError(say(voice, "Vérifie ton adresse e-mail.", "Vérifiez votre adresse e-mail."));
    setError("");
    setBusy(true);
    // Sent by the site's own mailbox: the sign-in service's e-mails did not arrive.
    const answer = await fetch("/api/path/email-link/", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: address, niveau: answers.target, joue: answers.level, attrib: readAttrib() }),
    })
      .then((r) => r.json() as Promise<{ ok?: boolean; error?: string }>)
      .catch((): { ok?: boolean; error?: string } => ({ error: "network" }));
    setBusy(false);
    if (!answer.ok)
      return setError(
        answer.error === "too_many"
          ? say(voice, "Trop de demandes d’un coup. Réessaie dans un moment.", "Trop de demandes d’un coup. Réessayez dans un moment.")
          : answer.error === "bad_email"
            ? say(voice, "Vérifie ton adresse e-mail.", "Vérifiez votre adresse e-mail.")
            : say(voice, "L’envoi n’a pas marché. Réessaie, ou continue avec Google.", "L’envoi n’a pas marché. Réessayez, ou continuez avec Google."),
      );
    setSent(address);
  };

  if (sent)
    return (
      <section className="pw-narrow" aria-labelledby="pw-title">
        {top}
        <span className="pf-mail" aria-hidden="true">
          <Mail size={28} />
        </span>
        <h1 id="pw-title">{say(voice, "Regarde tes e-mails.", "Regardez vos e-mails.")}</h1>
        {voice === "parent" ? (
          <p className="pw-lead">
            On vous a envoyé un lien à <strong>{sent}</strong>. Cliquez dessus pour continuer : vos réponses vous attendent.
          </p>
        ) : (
          <p className="pw-lead">
            On t’a envoyé un lien à <strong>{sent}</strong>. Clique dessus pour continuer : tes réponses t’attendent.
          </p>
        )}
        <button className="pw-more" onClick={() => setSent("")}>
          Changer d’adresse
        </button>
      </section>
    );

  return (
    <section className="pw-narrow" aria-labelledby="pw-title">
      {top}
      {back}
      <p className="pf-note">
        {matched} club{matched > 1 ? "s" : ""} {tierWord(answers.target || "regional", matched > 1)}{" "}
        {say(voice, "pour toi", "pour votre fils")}
      </p>
      <h1 id="pw-title">{say(voice, "Crée ton compte gratuit.", "Créez votre compte gratuit.")}</h1>
      <p className="pw-lead">
        {say(
          voice,
          "Encore quelques questions et on te propose les clubs qui correspondent pile à ta recherche. Gratuit, sans carte bancaire.",
          "Encore quelques questions et on vous propose les clubs qui correspondent pile à son profil. Gratuit, sans carte bancaire.",
        )}
      </p>
      <div className="pf-providers">
        {providers.google && (
          <button className="pf-provider" disabled={busy} onClick={() => void withProvider("google")}>
            <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
              <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
              <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
              <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
              <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
            </svg>
            Continuer avec Google
          </button>
        )}
        {providers.apple && (
          <button className="pf-provider is-apple" disabled={busy} onClick={() => void withProvider("apple")}>
            <svg width="18" height="20" viewBox="0 0 384 512" aria-hidden="true">
              <path
                fill="currentColor"
                d="M318.7 268.7c-.2-36.7 16.4-64.4 50-84.8-18.8-26.9-47.2-41.7-84.7-44.6-35.5-2.8-74.3 20.7-88.5 20.7-15 0-49.4-19.7-76.4-19.7C63.3 141.2 4 184.8 4 273.5q0 39.3 14.4 81.2c12.8 36.7 59 126.7 107.2 125.2 25.2-.6 43-17.9 75.8-17.9 31.8 0 48.3 17.9 76.4 17.9 48.6-.7 90.4-82.5 102.6-119.3-65.2-30.7-61.7-90-61.7-91.9zm-56.6-164.2c27.3-32.4 24.8-61.9 24-72.5-24.1 1.4-52 16.4-67.9 34.9-17.5 19.8-27.8 44.3-25.6 71.9 26.1 2 49.9-11.4 69.5-34.3z"
              />
            </svg>
            Continuer avec Apple
          </button>
        )}
      </div>
      {(providers.google || providers.apple) && (
        <div className="pw-or">
          <span>ou</span>
        </div>
      )}
      {prefilled && (
        <p className="pw-fine">
          {say(voice, "On a déjà ton adresse, il ne te reste qu’à confirmer.", "On a déjà votre adresse, il ne vous reste qu’à confirmer.")}
        </p>
      )}
      <form className="pf-email" onSubmit={(e) => void withEmail(e)}>
        <label>
          <span className="pw-sr">{say(voice, "Ton e-mail", "Votre e-mail")}</span>
          <input
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder={say(voice, "Ton e-mail", "Votre e-mail")}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            maxLength={160}
          />
        </label>
        <button className="pw-cta" disabled={busy}>
          {busy ? "Envoi…" : "Continuer avec mon e-mail"}
        </button>
      </form>
      {error && (
        <p className="pw-error" role="alert">
          {error}
        </p>
      )}
      <p className="pw-fine">
        {say(
          voice,
          "Pas de mot de passe : tu reçois un lien pour te connecter. En continuant, tu acceptes les",
          "Pas de mot de passe : vous recevez un lien pour vous connecter. En continuant, vous acceptez les",
        )}{" "}
        <a href="/conditions/">conditions</a> et la <a href="/confidentialite/">politique de confidentialité</a>.
      </p>
      {exit}
    </section>
  );
}
