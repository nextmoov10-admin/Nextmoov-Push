import { ArrowRight, Check, Coins, Minus, X } from "lucide-react";
import { clubs, contacts } from "@/lib/catalogue";
import { bestPack, formatPrice, packs, plans, type PackId, type PlanId } from "@/lib/plans";
import { clubContacts, clubPlace } from "@/lib/network";
import { LandingDemo, type DemoClub } from "./landing-demo";
import { LandingMotion } from "./landing-motion";
import { LandingPitch } from "./landing-pitch";
import { LandingAccount, LandingRedirect } from "./landing-session";

const planIds = Object.keys(plans) as PlanId[];
const packIds = Object.keys(packs) as PackId[];
const signup = (offer: string) => `/connexion/?offre=${offer}`;

const rows = [
  {
    step: "Choisis",
    title: "Trouve les clubs qui te correspondent",
    text: "Cherche par pays, région ou catégorie. Tu vois tout de suite qui contacter et à quel prix.",
    points: ["Filtres par pays, région et catégorie", "Une fiche par club"],
    image: "club",
    size: [1400, 952],
    chip: (clubCount: number) => `${clubCount} clubs à explorer`,
    alt: "La page d’un club et ses contacts",
  },
  {
    step: "Débloque",
    title: "Accède à la bonne personne",
    text: "Responsable des jeunes, recruteur, entraîneur : le numéro ou l’e-mail, quand le club le publie.",
    points: ["Un contact à la fois, sans engagement", "La source est indiquée"],
    image: "contact",
    size: [1000, 788],
    chip: (_clubs: number, lowest: number) => `Dès ${lowest} Moves le contact`,
    alt: "La fiche d’un contact avant son déblocage",
  },
  {
    step: "Agis",
    title: "Passe à l’action, préparé",
    text: "Tes contacts restent dans ton espace. Le Vestiaire t’aide à écrire ton message et à préparer ton essai.",
    points: ["Premier message, CV, jour de l’essai", "Vestiaire inclus dans Medium et Premium"],
    image: "vestiaire",
    size: [1400, 952],
    chip: () => "Inclus dès Medium",
    alt: "Les guides du Vestiaire dans NEXT MOVE",
  },
];

const planCopy: Record<PlanId, string> = {
  starter: "Pour contacter tes premiers clubs.",
  medium: "Pour démarcher chaque mois, bien préparé.",
  premium: "Pour viser large et multiplier les portes.",
};
const included = [
  "Tous les clubs du Réseau",
  "Ta carte joueur et ton CV à télécharger",
  "Le suivi de tes démarches",
];

const faq = [
  {
    q: "C’est quoi un Move ?",
    a: (low: number, high: number) =>
      `La monnaie de NEXT MOVE. Un contact du staff coûte de ${low} à ${high} Moves selon qu’il s’agit d’un e-mail ou d’un téléphone. Tes Moves n’expirent pas.`,
  },
  {
    q: "D’où viennent les contacts ?",
    a: () =>
      "De sources publiques : sites des clubs, ligues, districts et mairies. Une coordonnée peut changer avec le temps, c’est pourquoi la source est indiquée.",
  },
  {
    q: "Est-ce que le club va me répondre ?",
    a: () =>
      "Personne ne peut garantir une réponse ou une signature. NEXT MOVE te donne le moyen d’agir, le reste dépend de ton niveau et de ta façon de te présenter.",
  },
  {
    q: "Je peux arrêter quand je veux ?",
    a: () =>
      "Oui, depuis ton espace. L’abonnement court jusqu’à la fin du mois payé et tes Moves restent sur ton compte.",
  },
  {
    q: "J’ai moins de 16 ans, comment faire ?",
    a: () => "Un parent crée le compte et garde le mot de passe.",
  },
  {
    q: "Et les essais et les détections ?",
    a: () => "Ils arrivent bientôt. Tes Moves serviront aussi à y candidater.",
  },
];

const toDemo = (club: (typeof clubs)[number]): DemoClub => ({
  id: club.id,
  name: club.name,
  place: clubPlace(club),
  logo: club.logo,
  initials: club.initials,
});

/** The demo's club has a logo and something to buy; the others only fill its grid. */
function demoProps() {
  const hero =
    clubs.find(
      (c) => c.logo && clubContacts(c.id).filter((x) => x.cost > 0).length >= 2,
    ) ??
    clubs.find((c) => clubContacts(c.id).some((x) => x.cost > 0)) ??
    clubs[0];
  const withLogoFirst = [...clubs.filter((c) => c.logo), ...clubs.filter((c) => !c.logo)];
  return {
    club: toDemo(hero),
    others: withLogoFirst
      .filter((c) => c.id !== hero.id)
      .slice(0, 7)
      .map(toDemo),
    staff: clubContacts(hero.id).map((c) => ({
      id: c.id,
      role: c.role,
      cost: c.cost,
      phone: c.channel === "phone",
    })),
  };
}

function Logo() {
  return (
    <img src="/images/brand-wordmark-sm.webp" alt="NEXT MOVE" width={360} height={119} />
  );
}

function Frame({
  src,
  alt,
  size,
  chip,
}: {
  src: string;
  alt: string;
  size: number[];
  chip: string;
}) {
  return (
    <div className="lp-shot" data-reveal>
      <div className="lp-frame">
        <div className="lp-frame-bar" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
        <img
          src={`/images/produit/${src}.webp`}
          width={size[0]}
          height={size[1]}
          loading="lazy"
          alt={alt}
        />
      </div>
      <span className="lp-chip" aria-hidden="true">
        <Check size={14} />
        {chip}
      </span>
    </div>
  );
}

export function Landing() {
  const paid = contacts.filter((c) => c.cost > 0).map((c) => c.cost);
  const low = Math.min(...paid);
  const high = Math.max(...paid);
  const average = Math.round(paid.reduce((sum, cost) => sum + cost, 0) / paid.length);
  const regions = new Set(clubs.map((c) => c.region)).size;
  const lowest = formatPrice(Math.min(...planIds.map((id) => plans[id].priceCents)));
  return (
    <div className="lp">
      <a className="lp-skip" href="#main-content">
        Aller au contenu
      </a>
      <LandingRedirect />
      <LandingMotion />
      <LandingPitch />
      <header className="lp-nav">
        <div className="lp-wrap">
          <a className="lp-logo" href="/" aria-label="NEXT MOVE, accueil">
            <Logo />
          </a>
          <nav aria-label="Navigation principale">
            <a className="lp-link lp-link-wide" href="#produit">
              Produit
            </a>
            <a className="lp-link lp-link-wide" href="#tarifs">
              Tarifs
            </a>
            <a className="lp-link lp-link-wide" href="#faq">
              FAQ
            </a>
          </nav>
          <div className="lp-nav-end">
            <LandingAccount />
            <a className="lp-btn lp-btn-small" href="#tarifs">
              Commencer
            </a>
          </div>
        </div>
      </header>

      <main id="main-content">
        <section className="lp-hero">
          <svg className="lp-line lp-line-center" viewBox="0 0 1200 640" fill="none" aria-hidden="true" data-draw>
            <circle cx="600" cy="300" r="262" pathLength="1" />
            <path d="M0 300H1200" pathLength="1" />
            <circle cx="600" cy="300" r="5" className="lp-line-spot" />
          </svg>
          <div className="lp-wrap">
            <h1>
              Ne laisse plus ton avenir <span>au hasard</span>
            </h1>
            <p>
              Arrête d’attendre qu’un recruteur tombe sur toi. Trouve le club, débloque le
              bon contact et appelle.
            </p>
            <div className="lp-hero-shot">
              <LandingDemo {...demoProps()} />
            </div>
            <div className="lp-actions">
              <a className="lp-btn" href="#tarifs">
                Choisir mon offre <ArrowRight size={16} aria-hidden="true" />
              </a>
              <a className="lp-btn lp-btn-quiet" href="/app/#network">
                Voir les clubs
              </a>
            </div>
            <small>Dès {lowest} par mois · Résiliable à tout moment</small>
          </div>
        </section>

        <section className="lp-stats" aria-label="Le réseau en chiffres">
          <div className="lp-wrap">
            <dl>
              <div data-reveal style={{ "--d": "0ms" } as React.CSSProperties}>
                <dd data-count={clubs.length}>{clubs.length}</dd>
                <dt>clubs</dt>
              </div>
              <div data-reveal style={{ "--d": "120ms" } as React.CSSProperties}>
                <dd data-count={contacts.length}>{contacts.length}</dd>
                <dt>contacts</dt>
              </div>
              <div data-reveal style={{ "--d": "240ms" } as React.CSSProperties}>
                <dd data-count={regions}>{regions}</dd>
                <dt>régions</dt>
              </div>
            </dl>
          </div>
        </section>

        <section className="lp-section">
          <div className="lp-wrap">
            <header className="lp-head" data-reveal>
              <h2>Attendre est un pari. Appeler est un choix.</h2>
            </header>
            <div className="lp-compare">
              <span className="lp-compare-arrow" aria-hidden="true">
                <ArrowRight size={18} />
              </span>
              <div data-reveal>
                <h3>Attendre qu’on te repère</h3>
                <ul>
                  <li>
                    <X size={16} aria-hidden="true" />
                    Espérer qu’un recruteur soit là le bon jour
                  </li>
                  <li>
                    <X size={16} aria-hidden="true" />
                    Écrire sans savoir à qui
                  </li>
                  <li>
                    <X size={16} aria-hidden="true" />
                    Attendre que ça te tombe dessus
                  </li>
                </ul>
              </div>
              <div className="is-on" data-reveal style={{ "--d": "90ms" } as React.CSSProperties}>
                <h3>Faire ton move</h3>
                <ul>
                  <li>
                    <Check size={16} aria-hidden="true" />
                    Tu choisis les clubs qui t’intéressent
                  </li>
                  <li>
                    <Check size={16} aria-hidden="true" />
                    Tu parles à la bonne personne
                  </li>
                  <li>
                    <Check size={16} aria-hidden="true" />
                    Plus tu contactes, plus tu ouvres de portes
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </section>

        <section className="lp-section" id="produit" aria-label="Le produit">
          <div className="lp-wrap lp-rows">
            {rows.map((row, i) => (
              <article className="lp-row" key={row.step}>
                <div data-reveal>
                  <span className="lp-step">
                    <b>{i + 1}</b>
                    {row.step}
                  </span>
                  <h2>{row.title}</h2>
                  <p>{row.text}</p>
                  <ul>
                    {row.points.map((point) => (
                      <li key={point}>
                        <Check size={16} aria-hidden="true" />
                        {point}
                      </li>
                    ))}
                  </ul>
                </div>
                <Frame
                  src={row.image}
                  alt={row.alt}
                  size={row.size}
                  chip={row.chip(clubs.length, low)}
                />
              </article>
            ))}
          </div>
        </section>

        <section className="lp-section" id="tarifs">
          <svg className="lp-line lp-line-box" viewBox="0 0 1000 420" fill="none" aria-hidden="true" data-draw>
            <path d="M60 420V130H940V420" pathLength="1" />
            <path d="M335 130A176 176 0 0 1 665 130" pathLength="1" />
          </svg>
          <div className="lp-wrap">
            <header className="lp-head" data-reveal>
              <h2>Des tarifs simples</h2>
              <p>Résiliable à tout moment. Tes Moves restent acquis.</p>
            </header>
            <div className="lp-plans">
              {planIds.map((id, index) => {
                const offer = plans[id];
                const perMove = Math.round(offer.priceCents / offer.moves);
                const saving = 100 - perMove;
                return (
                  <article
                    key={id}
                    className={`lp-plan ${id === "medium" ? "is-advised" : ""}`}
                    aria-label={`Offre ${offer.name}`}
                    data-reveal
                    style={{ "--d": `${index * 70}ms` } as React.CSSProperties}
                  >
                    <header>
                      <h3>{offer.name}</h3>
                      {id === "medium" && <span>Recommandé</span>}
                    </header>
                    <p className="lp-plan-copy">{planCopy[id]}</p>
                    <p className="lp-price">
                      {formatPrice(offer.priceCents)} <small>/ mois</small>
                    </p>
                    <div className="lp-plan-moves">
                      <Coins size={22} aria-hidden="true" />
                      <p>
                        <strong>{offer.moves} Moves</strong>
                        <small>chaque mois</small>
                      </p>
                      <span>
                        {formatPrice(perMove)} le Move
                        <b>−{saving} %</b>
                      </span>
                    </div>
                    <ul>
                      <li>
                        <Check size={16} aria-hidden="true" />
                        <span>
                          <b>Environ {Math.floor(offer.moves / average)} contacts</b> par mois
                        </span>
                      </li>
                      <li>
                        <Check size={16} aria-hidden="true" />
                        Moves conservés d’un mois à l’autre
                      </li>
                      <li className={offer.lockerAccess ? "" : "is-off"}>
                        {offer.lockerAccess ? (
                          <Check size={16} aria-hidden="true" />
                        ) : (
                          <Minus size={16} aria-hidden="true" />
                        )}
                        {offer.lockerAccess
                          ? "Le Vestiaire : message, CV, jour de l’essai"
                          : "Sans le Vestiaire"}
                      </li>
                      {included.map((item) => (
                        <li key={item}>
                          <Check size={16} aria-hidden="true" />
                          {item}
                        </li>
                      ))}
                    </ul>
                    <a
                      className={`lp-btn ${id === "medium" ? "" : "lp-btn-quiet"}`}
                      href={signup(id)}
                    >
                      Prendre {offer.name}
                      <ArrowRight size={16} aria-hidden="true" />
                    </a>
                    <small className="lp-plan-note">Résiliable à tout moment</small>
                  </article>
                );
              })}
            </div>
            <p className="lp-saving-note">
              Réduction calculée par rapport à la recharge de 10 €, sans abonnement. Paiement sécurisé par Stripe.
            </p>
            <section className="lp-recharge" aria-labelledby="recharge-title" data-reveal>
              <div className="lp-recharge-head">
                <h3 id="recharge-title">Sans abonnement</h3>
                <p>Recharge quand tu veux. Tes Moves n’expirent pas.</p>
              </div>
              <div className="lp-packs">
                {packIds.map((id) => (
                  <a
                    key={id}
                    href={signup(id)}
                    className={id === bestPack ? "is-best" : undefined}
                  >
                    <span className="lp-pack-icon" aria-hidden="true">
                      <Coins size={22} />
                    </span>
                    <span className="lp-pack-text">
                      <strong>
                        {packs[id].moves} Moves
                        {packs[id].bonus > 0 && (
                          <em className="lp-pack-bonus">+{packs[id].bonus} offerts</em>
                        )}
                        {id === bestPack && <em className="lp-pack-best">Meilleure offre</em>}
                      </strong>
                      <small>
                        Environ {Math.floor(packs[id].moves / average)} contacts
                      </small>
                    </span>
                    <span className="lp-pack-price">
                      {formatPrice(packs[id].priceCents)}
                      <ArrowRight size={16} aria-hidden="true" />
                    </span>
                  </a>
                ))}
              </div>
            </section>
            <div className="lp-free" data-reveal>
              <p>
                <strong>Pas encore prêt ?</strong> Explore les clubs et débloque leurs
                contacts généraux gratuitement.
              </p>
              <a className="lp-btn lp-btn-quiet lp-btn-small" href="/connexion/">
                Créer mon compte
              </a>
            </div>
          </div>
        </section>

        <section className="lp-section" id="faq">
          <svg className="lp-line lp-line-corner" viewBox="0 0 170 170" fill="none" aria-hidden="true" data-draw>
            <path d="M1 0V169H170" pathLength="1" />
            <path d="M1 133A36 36 0 0 1 37 169" pathLength="1" />
          </svg>
          <svg className="lp-line lp-line-corner is-right" viewBox="0 0 170 170" fill="none" aria-hidden="true" data-draw>
            <path d="M1 0V169H170" pathLength="1" />
            <path d="M1 133A36 36 0 0 1 37 169" pathLength="1" />
          </svg>
          <div className="lp-wrap lp-faq" data-reveal>
            <h2>Questions fréquentes</h2>
            <div>
              {faq.map(({ q, a }) => (
                <details key={q}>
                  <summary>{q}</summary>
                  <p>{a(low, high)}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

      </main>

      <footer className="lp-footer">
        <div className="lp-wrap">
          <Logo />
          <p>
            NEXT MOVE n’est lié à aucun des clubs cités et ne garantit ni réponse, ni
            essai, ni signature. Paiement sécurisé par Stripe.
          </p>
        </div>
      </footer>
    </div>
  );
}
