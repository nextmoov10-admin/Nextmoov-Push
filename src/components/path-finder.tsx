"use client";

import { ArrowLeft, ChevronRight, Lock, Mail, Phone, Search } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { clubs, contacts, type Club, type Contact } from "@/lib/catalogue";
import { loadContent } from "@/lib/content";
import { clubBands, clubCategories, clubContacts, clubPlace } from "@/lib/network";
import { clubTier, clubTierIds, clubTierLabels, type ClubTier } from "@/lib/club-tiers";
import { pathQuestions, savePathIntent } from "@/lib/path-intent";
import { PathAccess } from "./path-access";
import { PathFunnel, readFunnel } from "./path-funnel";
import { readVoice, say, type Voice } from "@/lib/voice";

/** `all`: the whole list of clubs, searched by hand, instead of the questions and the selection they lead to. */
type View = { category: string; tier: "" | ClubTier; club: string; contact: string; stage: "" | "profil" | "acces"; all: boolean };
const stepsFor = (voice: Voice) => ["Les clubs", "Le club", "Le contact", say(voice, "Ton profil", "Son profil"), say(voice, "Ton accès", "Votre accès")];
/** The profile questions, about the son when a parent answers. */
const parentTitles: Record<string, string> = {
  position: "À quel poste joue-t-il ?",
  level: "Son niveau aujourd’hui ?",
  goal: "Qu’est-ce qu’il vise cette saison ?",
};

const plain = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
const categoryOrder = (id: string) => (id.startsWith("U") ? Number(id.slice(1)) : 99);
// No contact is given away: without a price of its own, it simply comes with the subscription.
const price = (cost: number) => (cost ? `${cost} Moov${cost > 1 ? "s" : ""}` : "");

function readView(): View {
  const p = new URLSearchParams(window.location.search);
  return {
    category: p.get("categorie") ?? "",
    tier: clubTierIds.find((t) => t === p.get("niveau")) ?? "",
    club: p.get("club") ?? "",
    contact: p.get("contact") ?? "",
    stage: p.get("etape") === "profil" ? "profil" : p.get("etape") === "acces" ? "acces" : "",
    all: p.get("tous") === "1" || p.has("q") || Boolean(p.get("categorie")),
  };
}
function address(view: View) {
  const p = new URLSearchParams();
  if (view.category) p.set("categorie", view.category);
  if (view.tier) p.set("niveau", view.tier);
  if (view.club) p.set("club", view.club);
  if (view.contact) p.set("contact", view.contact);
  if (view.stage) p.set("etape", view.stage);
  if (view.all) p.set("tous", "1");
  const query = p.toString();
  return `/decouvrir/${query ? `?${query}` : ""}`;
}

/** Three questions, one at a time. The answers follow the player into their account. */
const questions = pathQuestions;
type Answers = Record<(typeof questions)[number]["id"], string>;

export function Crest({
  club,
  size = "",
}: {
  club: { logo?: string | null; initials: string };
  size?: "" | "is-big";
}) {
  return (
    <span className={`pw-crest ${size}`} aria-hidden="true">
      {club.logo ? <img src={club.logo} width={96} height={96} alt="" loading="lazy" /> : club.initials}
    </span>
  );
}

/** The club's own colours, blurred wide behind the page: each club sets its own mood. */
export function Ambient({ club }: { club: { logo?: string | null } }) {
  return club.logo ? (
    <div className="pw-ambient" aria-hidden="true">
      <img src={club.logo} alt="" />
    </div>
  ) : null;
}

/**
 * The public path, without an account: the clubs, one club and who works
 * there, one contact shown locked, then three questions before the account.
 * Each step has its own address, so the browser's back button steps back.
 */
export function PathFinder() {
  const [view, setView] = useState<View>({ category: "", tier: "", club: "", contact: "", stage: "", all: false });
  const [ready, setReady] = useState(false);
  const [, setLoaded] = useState(0);
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(24);
  const [answers, setAnswers] = useState<Answers>({ position: "", level: "", goal: "" });
  const [voice, setVoice] = useState<Voice>("player");
  const steps = stepsFor(voice);

  useEffect(() => {
    setView(readView());
    setVoice(readVoice());
    // The answers given on the way in: a contact opened from the selection goes straight to the offer.
    const told = readFunnel();
    setAnswers({ position: told.position, level: told.level, goal: told.goal });
    // The map of the sales page opens the search on a region.
    setQuery(new URLSearchParams(window.location.search).get("q")?.slice(0, 80) ?? "");
    const back = () => setView(readView());
    window.addEventListener("popstate", back);
    // The contacts all come from what the team published: the list is shown once it has arrived
    // (loadContent always answers, at worst after its own time limit).
    void loadContent().then((changed) => {
      if (changed) setLoaded((n) => n + 1);
      setReady(true);
    });
    return () => window.removeEventListener("popstate", back);
  }, []);

  const go = useCallback((next: View) => {
    window.history.pushState(null, "", address(next));
    setView(next);
    window.scrollTo(0, 0);
  }, []);

  const club = clubs.find((c) => c.id === view.club) ?? null;
  const contact = club ? (contacts.find((c) => c.id === view.contact && c.clubId === club.id) ?? null) : null;
  const step = contact && view.stage === "acces" ? 4 : contact && view.stage ? 3 : contact ? 2 : club ? 1 : 0;

  // Every category a player can be in, whether or not a club lists it yet.
  const categories = ["U14", "U15", "U16", "U17", "U18", "U19", "Seniors"];

  const found = useMemo(() => {
    const words = plain(query).trim().split(/\s+/).filter(Boolean);
    return clubs
      .filter((c) => !view.category || clubCategories(c).includes(view.category))
      .filter((c) => !view.tier || clubTier(c) === view.tier)
      .filter((c) => words.every((w) => plain(`${c.name} ${c.city} ${c.region}`).includes(w)))
      .map((c) => {
        const staff = clubContacts(c.id);
        // People with a stated function are what a player looks for: a switchboard number counts less.
        return { club: c, count: staff.length, named: staff.filter((s) => !/^(Contact|Secrétariat) du club$/.test(s.role)).length };
      })
      .filter((c) => c.count > 0)
      .sort(
        (a, b) =>
          Number(Boolean(b.club.logo)) - Number(Boolean(a.club.logo)) ||
          b.named - a.named ||
          b.count - a.count ||
          a.club.name.localeCompare(b.club.name, "fr"),
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, view.category, view.tier, clubs.length, contacts.length]);

  const back =
    step === 4
      ? { label: "Retour au contact", to: { ...view, stage: "" as const } }
      : step === 3
        ? { label: "Retour au contact", to: { ...view, stage: "" as const } }
        : step === 2
          ? { label: "Retour au club", to: { ...view, contact: "", stage: "" as const } }
          : step === 1
            ? { label: "Retour aux clubs", to: { ...view, club: "", contact: "", stage: "" as const } }
            : null;

  const asked = questions.find((q) => !answers[q.id]);
  const answer = (id: keyof Answers, option: string) => {
    const next = { ...answers, [id]: option };
    setAnswers(next);
    if (!club || !contact || questions.some((q) => !next[q.id])) return;
    // The last answer opens the offer; the answers follow the player into their space.
    savePathIntent({ category: view.category, club: club.id, contact: contact.id, ...next });
    go({ ...view, stage: "acces" });
  };

  return (
    <div className={`lp pw ${step === 0 ? "is-wide" : ""}`}>
      {club && step > 0 && <Ambient club={club} />}
      <header className="pw-top">
        <a href="/" aria-label="NextMoov, accueil">
          <img src="/images/brand-nextmoov.webp" alt="NextMoov" width={558} height={180} />
        </a>
        <a className="pw-link" href="/connexion/?mode=connexion">
          Se connecter
        </a>
      </header>

      <main className="pw-main" id="main-content">
        {(step > 0 || view.all) && (
        <nav className="pw-steps" aria-label="Progression">
          <ol>
            {steps.map((label, i) => (
              <li key={label} className={i < step ? "is-done" : ""} aria-current={i === step ? "step" : undefined}>
                <span>{label}</span>
              </li>
            ))}
          </ol>
          <p>
            Étape {step + 1} sur {steps.length} · {steps[step]}
          </p>
        </nav>
        )}

        {back && (
          <button className="pw-back" onClick={() => go(back.to)}>
            <ArrowLeft size={16} aria-hidden="true" />
            {back.label}
          </button>
        )}

        {!ready ? (
          // What the server sends before the browser has read the address: the page says what it is
          // (to a visitor on a slow phone and to a search engine) instead of staying empty.
          <section aria-labelledby="pw-title">
            <h1 id="pw-title">Trouve ton club de football</h1>
            <p className="pw-lead">Choisis un club pour voir qui y travaille. Chercher ne demande aucun compte.</p>
          </section>
        ) : step === 0 && !view.all ? (
          <PathFunnel
            onPick={(id) => go({ ...view, club: id, contact: "", stage: "" })}
            onBrowse={(q) => {
              setQuery(q ?? "");
              setShown(24);
              go({ ...view, all: true });
            }}
          />
        ) : step === 0 ? (
          <section aria-labelledby="pw-title">
            <h1 id="pw-title">
              {found.length} club{found.length > 1 ? "s" : ""}
              {view.tier ? ` · ${clubTierLabels[view.tier]}` : ""}
              {view.category ? ` en ${view.category}` : ""}
            </h1>
            <p className="pw-lead">
              {say(
                voice,
                "Choisis un club pour voir qui y travaille. Chercher ne demande aucun compte.",
                "Choisissez un club pour voir qui y travaille. Chercher ne demande aucun compte.",
              )}
            </p>
            <button
              className="pf-exit is-inline"
              onClick={() => {
                setQuery("");
                go({ ...view, tier: "", category: "", all: false });
              }}
            >
              {say(
                voice,
                "Pas d’idée ? Réponds à quelques questions, on te propose des clubs",
                "Pas d’idée ? Répondez à quelques questions, on vous propose des clubs",
              )}
              <ChevronRight size={15} aria-hidden="true" />
            </button>
            <div className="pw-tools">
              <label className="pw-search">
                <Search size={18} aria-hidden="true" />
                <span className="pw-sr">Chercher un club, une ville, une région</span>
                <input
                  type="search"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setShown(24);
                  }}
                  placeholder="Un club, une ville, une région"
                  autoComplete="off"
                />
              </label>
              <div className="pw-seg" role="group" aria-label="Niveau visé">
                {(["", ...clubTierIds] as const).map((id) => (
                  <button
                    key={id}
                    aria-pressed={view.tier === id}
                    onClick={() => {
                      setShown(24);
                      go({ ...view, tier: id, club: "", contact: "", stage: "" });
                    }}
                  >
                    {id ? clubTierLabels[id] : "Tous niveaux"}
                  </button>
                ))}
              </div>
              <div className="pw-seg is-scroll" role="group" aria-label="Catégorie">
                {["", ...categories].map((id) => (
                  <button
                    key={id}
                    aria-pressed={view.category === id}
                    onClick={() => {
                      setShown(24);
                      go({ ...view, category: id, club: "", contact: "", stage: "" });
                    }}
                  >
                    {id || "Toutes"}
                  </button>
                ))}
              </div>
            </div>
            {found.length === 0 ? (
              <p className="pw-empty">
                {say(
                  voice,
                  "Aucun club ne correspond pour l’instant. Essaie un autre niveau, une autre catégorie ou une autre ville : le Réseau s’agrandit chaque semaine.",
                  "Aucun club ne correspond pour l’instant. Essayez un autre niveau, une autre catégorie ou une autre ville : le Réseau s’agrandit chaque semaine.",
                )}
              </p>
            ) : (
              <ul className="pw-grid">
                {found.slice(0, shown).map(({ club: c, count }) => (
                  <li key={c.id}>
                    <button onClick={() => go({ ...view, club: c.id, contact: "", stage: "" })}>
                      <Crest club={c} size="is-big" />
                      <strong>{c.name}</strong>
                      <small>{clubPlace(c)}</small>
                      <em>
                        {count} contact{count > 1 ? "s" : ""}
                        <ChevronRight size={16} aria-hidden="true" />
                      </em>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {found.length > shown && (
              <button className="pw-more" onClick={() => setShown((n) => n + 24)}>
                Afficher plus de clubs
              </button>
            )}
          </section>
        ) : step === 1 && club ? (
          <section aria-labelledby="pw-title">
            <div className="pw-club">
              <Crest club={club} size="is-big" />
              <div>
                <h1 id="pw-title">{club.name}</h1>
                <p className="pw-lead">
                  {[clubPlace(club), `${clubContacts(club.id).length} contact${clubContacts(club.id).length > 1 ? "s" : ""}`]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
            </div>
            {clubBands(club)
              .filter((band) => band.contacts.length > 0)
              .map((band) => (
                <div key={band.id} className="pw-band">
                  <h2>{band.label}</h2>
                  <ul className="pw-list">
                    {band.contacts.map((c) => (
                      <li key={c.id}>
                        <button onClick={() => go({ ...view, contact: c.id, stage: "" })}>
                          <span className="pw-channel" aria-hidden="true">
                            {c.channel === "email" ? <Mail size={18} /> : <Phone size={18} />}
                          </span>
                          <span>
                            <strong>{c.role}</strong>
                            <small>{c.channel === "email" ? "E-mail" : "Téléphone"}</small>
                          </span>
                          <em>
                            <Lock size={14} aria-hidden="true" />
                            {price(c.cost)}
                          </em>
                          <ChevronRight size={18} aria-hidden="true" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
          </section>
        ) : step === 2 && club && contact ? (
          <ContactStep
            club={club}
            contact={contact}
            voice={voice}
            onNext={() => {
              // Answered on the way in, maybe since this page opened: no need to ask again.
              const told = readFunnel();
              const merged = { position: answers.position || told.position, level: answers.level || told.level, goal: answers.goal || told.goal };
              setAnswers(merged);
              const missing = questions.some((q) => !merged[q.id]);
              if (!missing) savePathIntent({ category: view.category, club: club.id, contact: contact.id, ...merged });
              go({ ...view, stage: missing ? "profil" : "acces" });
            }}
          />
        ) : step === 3 && club && contact ? (
          <section aria-labelledby="pw-title" className="pw-narrow">
            {asked ? (
              <>
                <p className="pw-count">
                  Question {questions.indexOf(asked) + 1} sur {questions.length}
                </p>
                <h1 id="pw-title">{voice === "parent" ? (parentTitles[asked.id] ?? asked.title) : asked.title}</h1>
                <p className="pw-lead">
                  {say(
                    voice,
                    "Tes réponses servent à te proposer les bons clubs et à remplir ta carte joueur.",
                    "Vos réponses servent à lui proposer les bons clubs et à remplir sa carte joueur.",
                  )}
                </p>
                <div className="pw-options" key={asked.id}>
                  {asked.options.map((option) => (
                    <button key={option} onClick={() => answer(asked.id, option)}>
                      {option}
                      <ChevronRight size={18} aria-hidden="true" />
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <>
                <h1 id="pw-title">C’est noté.</h1>
                <ul className="pw-recap">
                  {questions.map((q) => (
                    <li key={q.id}>{answers[q.id]}</li>
                  ))}
                </ul>
                <button className="pw-cta" onClick={() => go({ ...view, stage: "acces" })}>
                  Continuer
                </button>
                <button className="pw-more" onClick={() => setAnswers({ position: "", level: "", goal: "" })}>
                  Modifier mes réponses
                </button>
              </>
            )}
          </section>
        ) : step === 4 && club && contact ? (
          <PathAccess club={club} contact={contact} voice={voice} />
        ) : (
          <section className="pw-narrow">
            <h1>Ce club n’est plus dans le Réseau.</h1>
            <button className="pw-cta" onClick={() => go({ category: "", tier: "", club: "", contact: "", stage: "", all: true })}>
              Voir tous les clubs
            </button>
          </section>
        )}
      </main>
    </div>
  );
}

function ContactStep({ club, contact, onNext, voice }: { club: Club; contact: Contact; onNext: () => void; voice: Voice }) {
  const others = clubContacts(club.id).length - 1;
  return (
    <section aria-labelledby="pw-title" className="pw-narrow">
      <div className="pw-card">
        <Crest club={club} size="is-big" />
        <p className="pw-card-club">
          <strong>{club.name}</strong>
          {clubPlace(club)}
        </p>
        <h1 id="pw-title">{contact.role}</h1>
        <dl>
          <div>
            <dt>Nom</dt>
            <dd aria-label="masqué">•••••• ••••••••</dd>
          </div>
          <div>
            <dt>{contact.channel === "email" ? "E-mail" : "Téléphone"}</dt>
            <dd aria-label="masqué">{contact.channel === "email" ? "••••••••@••••••.fr" : "•• •• •• •• ••"}</dd>
          </div>
        </dl>
        <button className="pw-cta" onClick={onNext}>
          <Lock size={18} aria-hidden="true" />
          {contact.cost ? `Débloquer · ${price(contact.cost)}` : "Débloquer ce contact"}
        </button>
        <p className="pw-card-note">
          {say(voice, "Une fois débloqué, le contact reste dans ton espace.", "Une fois débloqué, le contact reste dans votre espace.")}
          {others > 0 ? ` ${others} autre${others > 1 ? "s" : ""} contact${others > 1 ? "s" : ""} dans ce club.` : ""}
        </p>
      </div>
    </section>
  );
}
