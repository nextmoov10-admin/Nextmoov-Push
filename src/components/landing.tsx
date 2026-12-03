import {
  ArrowRight,
  Check,
  Play,
  X,
} from "lucide-react";
import { existsSync } from "node:fs";
import path from "node:path";
import type { Club } from "@/lib/catalogue";
import { regionCount } from "@/lib/network";
import { clubTier, clubTierIds, clubTierLabels } from "@/lib/club-tiers";
import { CONTACT_MOVES, formatPrice, planCopy, plans, type PlanId } from "@/lib/plans";
import { SITE_URL } from "@/lib/site";
import { serverCatalogue } from "@/lib/server/content";
import { HeroFinder, type HeroEmblem, type HeroTier } from "./hero-finder";
import { publisher } from "@/lib/legal";
import { HowFlow } from "./how-flow";
import { LegalLinks } from "./legal-page";
import { LandingMotion } from "./landing-motion";
import { LandingAccount, LandingRedirect } from "./landing-session";

const planIds = Object.keys(plans) as PlanId[];

/** Numbers a plan unlocks each month, and what one of them costs: "0,75 €", from the real prices. */
const numbersOf = (id: PlanId) => Math.floor(plans[id].moves / CONTACT_MOVES);
const pricePerNumber = (id: PlanId) => formatPrice(Math.round(plans[id].priceCents / numbersOf(id)));

/** "+3 000": the real total, rounded down to the thousand so the "+" stays true. */
function roundedDown(n: number): string {
  const floor = n >= 1000 ? Math.floor(n / 1000) * 1000 : n;
  return `+${new Intl.NumberFormat("fr-FR").format(floor).replace(/ /g, " ")}`;
}

const faq = [
  {
    q: "C’est pas une arnaque ?",
    a: "Le prix est affiché avant que tu crées un compte. Tu cherches un club et tu vois qui contacter gratuitement. L’abonnement t’ouvre ensuite l’espace membre et te donne tes Moovs pour débloquer les contacts : il n’y a pas de compte gratuit.",
  },
  {
    q: "C’est quoi, un Moov ?",
    a: "1 Moov = 1 numéro de coach débloqué. Ceux que tu n’utilises pas restent sur ton compte, et si un numéro est faux on te rend ton Moov.",
  },
  {
    q: "Comment les contacts sont vérifiés ?",
    a: "Chaque contact vient d’une source publique (site du club, ligue, district, mairie) et il est vérifié avant d’être mis en ligne. La source est indiquée sur sa fiche. S’il n’est plus le bon, signale-le : ton Moov t’est rendu.",
  },
  {
    q: "Et si le coach ne me répond pas ?",
    a: "Ça arrivera. Personne ne peut garantir une réponse, mais la façon d’écrire change beaucoup le taux de réponse.",
  },
  {
    q: "C’est pour quel niveau ?",
    a: "Du district à la Ligue 3. Tu cherches des clubs au-dessus de ton niveau actuel, c’est le principe.",
  },
  {
    q: "Je peux payer si j’ai pas de carte ?",
    a: "Oui. Au moment de payer, tu peux envoyer un lien de paiement à tes parents : ils paient depuis leur téléphone, sans créer de compte.",
  },
  {
    q: "Je peux résilier quand ?",
    a: "Quand tu veux, depuis ton espace. L’abonnement court jusqu’à la fin du mois payé. Ensuite l’espace membre se ferme ; tes Moovs et tes contacts débloqués restent sur ton compte et tu les retrouves si tu te réabonnes.",
  },
];

/** Buttons by place on the page: top and middle, price cards, last call. */
const CTA = "Choisis ton club de rêve";
const CTA_PLANS = "Je veux les numéros";
const CTA_LAST = "Trouve ton futur coach";
/** Every button of the page leads to the search: the offer comes once a contact is found. */
const FIND = "/decouvrir/";

const pains = [
  "Tu fais une grosse saison. Aucun club, aucun recruteur ne t’appelle.",
  "Tu passes une détection avec 40 autres joueurs. T’es pas pris. On t’a jamais dit pourquoi.",
  "Tu postes tes actions en espérant qu’un recruteur tombe dessus. Alors que personne ne recrute comme ça.",
  "Ton coach ou tes proches n’ont pas de réseau suffisant.",
];
const networkWays = [
  "Un proche qui bosse dans le milieu",
  "Être passé par un centre de formation",
  "Ton coach a un carnet d’adresses, et accepte de s’en servir pour toi",
  "T’as déjà joué assez haut pour en avoir toi-même",
];
const nots = [
  {
    label: "Une appli à profils",
    price: "",
    them: "Tu déposes ton profil et tu attends qu’on te trouve. Les coachs ne scrollent pas des profils, ils répondent à des messages perso.",
    us: "Tu choisis le club et tu écris toi-même à la bonne personne.",
  },
  {
    label: "Une détection",
    price: "90 €",
    them: "Vingt minutes avec cent cinquante autres joueurs, et une liste affichée sans ton nom ni une ligne d’explication.",
    us: `${plans.starter.moves} contacts par mois dès ${formatPrice(plans.starter.priceCents)}.`,
  },
  {
    label: "Un stage à l’étranger",
    price: "1 300 €",
    them: "Un blason de club pro en photo de couverture et une promesse de signer un contrat à la fin.",
    us: "Aucune promesse de signature : un vrai contact, vérifié.",
  },
  {
    label: "Un agent",
    price: "",
    them: "Il te dit que t’as du potentiel, sans te donner le moindre contact.",
    us: "L’e-mail ou le téléphone de celui qui décide.",
  },
];
const after = [
  { when: "Aujourd’hui", text: "Tu débloques l’e-mail ou le téléphone, vérifié. Tu le gardes." },
  { when: "Ensuite", text: "Tu lui écris toi-même, depuis ton téléphone, et tu suis ta démarche dans ton espace." },
  { when: "Si le contact n’est plus le bon", text: "Signale-le depuis sa fiche : on vérifie, et ton Moov t’est rendu." },
];

/** Real testimonials only. The section and its menu link appear once this list has entries. */
const testimonials: { name: string; quote: string; poster: string; video: string }[] = [];

/** The founders, each with the line that made NextMoov, their story and what it says. */
const founders = [
  {
    name: "Clément",
    file: "clement",
    quote: "Si je n’avais pas contacté les coachs moi-même, je n’aurais jamais signé en National.",
    story: [
      "Passé par les meilleures catégories jeunes, dont les U17 et U19 Nationaux. Dès 16 ans, il prend sa carrière en main : il cherche lui-même les numéros et appelle tous les coachs possibles. Résultat : des essais à la chaîne, jusqu’en Serie D italienne, puis une signature en National 2, en Corse, où il joue aujourd’hui.",
    ],
    take: "NextMoov est né de sa méthode : contacter directement les coachs, sans attendre qu’ils viennent te chercher. La seule méthode où tu es sûr d’avoir des réponses.",
  },
  {
    name: "Hugo",
    file: "hugo",
    quote: "À 17 ans, je jouais en seniors R2. Il m’a manqué un numéro pour aller plus haut.",
    story: [
      "Il intègre le groupe R2 senior du meilleur club de son petit département. Mais en Ardèche, la R2 est le plafond : pas de club de niveau supérieur autour, pas de recruteur en tribune, personne pour le repérer. Des années plus tard, devenu préparateur physique au GF38 (Ligue 2), il voit enfin comment les joueurs sont repérés : par le réseau.",
    ],
    take: "Énormément de joueurs ont le niveau et restent bloqués, juste parce que personne ne les connaît. NextMoov, c’est le numéro qui lui a manqué.",
  },
  {
    name: "Kilian",
    file: "kylian",
    quote: "J’étais parmi les 30 derniers sur 5 000 pour le Pôle Espoir. Une seule journée a tout décidé.",
    story: [
      "Le talent, il l’avait : appelé en détection par l’OM et Montpellier, puis qualifié pour le dernier tour du Pôle Espoir PACA.",
      "À 16 ans, repéré en détection, il s’entraîne déjà avec le groupe U17 Nationaux d’un club pro, et le coach veut le signer. Au dernier moment, le fils d’un dirigeant passe devant lui. Recalé, sans explication : sa saison semble finie avant d’avoir commencé. Puis son téléphone sonne. Au bout du fil, une connaissance, coach d’un autre club de U17 Nationaux, qui le veut dans son équipe. Il y signe, et en devient le capitaine.",
    ],
    take: "Ce n’est pas toujours le meilleur qui signe. C’est celui qui a le plus de réseau.",
  },
].map((f) => ({ ...f, role: "Co-fondateur", photo: `/images/vente/fondateur-${f.file}.webp` }));

/** What the demonstration of the steps needs of a club, and nothing else. */
const flowClub = (club: Club) => ({
  id: club.id,
  name: club.name,
  region: club.region,
  logo: club.logo,
  initials: club.initials,
});

function Logo() {
  return (
    <img src="/images/brand-nextmoov.webp" alt="NextMoov" width={558} height={180} />
  );
}

function Join({ label = CTA, href = FIND, dark = false }: { label?: string; href?: string; dark?: boolean }) {
  return (
    <a className={`sp-cta ${dark ? "is-dark" : ""}`} href={href}>
      {label}
      <ArrowRight size={20} aria-hidden="true" />
    </a>
  );
}

/** The hero plays a film as soon as its file is there; until then the picture stands alone. */
const heroFilm = existsSync(path.join(process.cwd(), "public/images/vente/hero-film.mp4"));

/** The emblems of each level (files from Wikipedia and Wikimedia; marks of the FFF and of its leagues). */
const emblems: Record<"regional" | "national" | "etranger", HeroEmblem[]> = {
  national: [
    { file: "national", name: "National", w: 332, h: 360 },
    { file: "u17-national", name: "Championnat National U17", w: 332, h: 360 },
    { file: "national-2", name: "National 2", w: 360, h: 347 },
    { file: "coupe-de-france", name: "Coupe de France", w: 360, h: 353 },
    { file: "national-3", name: "National 3", w: 360, h: 347 },
    { file: "coupe-gambardella", name: "Coupe Gambardella", w: 360, h: 317 },
  ],
  regional: [
    { file: "ligue-occitanie", name: "Ligue de football d’Occitanie", w: 263, h: 360 },
    { file: "ligue-nouvelle-aquitaine", name: "Ligue de football Nouvelle-Aquitaine", w: 116, h: 146 },
    { file: "ligue-auvergne-rhone-alpes", name: "Ligue Auvergne-Rhône-Alpes de football", w: 312, h: 360 },
    { file: "ligue-hauts-de-france", name: "Ligue de football des Hauts-de-France", w: 242, h: 186 },
    { file: "ligue-mediterranee", name: "Ligue de la Méditerranée", w: 300, h: 300 },
    { file: "ligue-paris-idf", name: "Ligue de Paris Île-de-France", w: 245, h: 360 },
  ],
  // Foreign championships: files from Wikimedia Commons, marks of each league. No club is
  // promised by them: they show where the Réseau is heading.
  etranger: [
    { file: "etranger-laliga", name: "LaLiga (Espagne)", w: 360, h: 360 },
    { file: "etranger-premier-league", name: "Premier League (Angleterre)", w: 360, h: 360 },
    { file: "etranger-serie-a", name: "Serie A (Italie)", w: 360, h: 360 },
    { file: "etranger-pro-league", name: "Pro League (Belgique)", w: 360, h: 360 },
    { file: "etranger-eredivisie", name: "Eredivisie (Pays-Bas)", w: 360, h: 360 },
  ],
};

/** What search engines read of the page: who publishes it, what it sells, and its questions. */
function structuredData() {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${SITE_URL}/#organization`,
        name: "NextMoov",
        url: `${SITE_URL}/`,
        logo: `${SITE_URL}/images/brand-icon.png`,
      },
      {
        "@type": "WebSite",
        "@id": `${SITE_URL}/#website`,
        name: "NextMoov",
        url: `${SITE_URL}/`,
        inLanguage: "fr-FR",
        publisher: { "@id": `${SITE_URL}/#organization` },
      },
      {
        "@type": "Product",
        name: "Abonnement NextMoov",
        description:
          "Le contact direct des entraîneurs, recruteurs et responsables des clubs de football. 1 Moov = 1 contact débloqué.",
        brand: { "@id": `${SITE_URL}/#organization` },
        image: `${SITE_URL}/images/partage.jpg`,
        offers: planIds.map((id) => ({
          "@type": "Offer",
          name: plans[id].name,
          price: (plans[id].priceCents / 100).toFixed(2),
          priceCurrency: "EUR",
          url: `${SITE_URL}/#tarifs`,
          availability: "https://schema.org/InStock",
        })),
      },
      {
        "@type": "FAQPage",
        mainEntity: faq.map(({ q, a }) => ({
          "@type": "Question",
          name: q,
          acceptedAnswer: { "@type": "Answer", text: a },
        })),
      },
    ],
  };
}

/** The March trials the top banner counts down to. Past that day the banner disappears. */
const TRIALS_DATE = "2027-03-01";

/** Whole days from today (Paris calendar) to the trials, or null once they have started. */
function daysToTrials(): number | null {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date());
  const days = Math.round((Date.parse(TRIALS_DATE) - Date.parse(today)) / 86_400_000);
  return days > 0 ? days : null;
}

export async function Landing() {
  const trialsIn = daysToTrials();
  // What the team published in /admin joins the built-in catalogue: the figures of the page
  // follow the Réseau without a new build (the page is refreshed every few minutes).
  const catalogue = await serverCatalogue();
  // Agents' agencies are not clubs: they stay out of every count and crest of this page.
  const clubs = catalogue.clubs.filter((c) => c.kind !== "agency");
  const contacts = catalogue.contacts;
  const heroTiers: HeroTier[] = clubTierIds.map((id) => ({
    id,
    label: clubTierLabels[id],
    clubs: clubs.filter((c) => clubTier(c) === id).length,
  }));
  const regions = regionCount(clubs);
  // Clubs without a country are French ones. Both figures follow the base: "+3 000 clubs dans 20 pays".
  const countries = new Set(clubs.map((c) => c.country || "France")).size;
  const reach = `${roundedDown(clubs.length)} clubs dans ${countries} pays`;
  const crests = clubs.filter((c) => c.logo);
  // The moving rows show a part of them: hundreds of pictures in motion weigh on a phone, and
  // the eye does not count them. The figures beside the rows give the real number.
  const rowCrests = crests.slice(0, 36);
  const REEL = 14;
  // The pictures of the three steps show real clubs and real roles of the catalogue.
  const staffOf = (id: string) => contacts.filter((c) => c.clubId === id).length;
  const stepClub = [...crests].sort((a, b) => staffOf(b.id) - staffOf(a.id) || a.id.localeCompare(b.id))[0] ?? clubs[0];
  const stepClubs = crests.filter((c) => c.id !== stepClub?.id).slice(0, 3);
  const stepRoles = [
    ...new Set([
      ...contacts.filter((c) => c.role !== "Contact du club").map((c) => c.role),
      "Responsable des jeunes",
      "Entraîneur",
      "Recruteur",
    ]),
  ].slice(0, 3);
  const how = [
    {
      title: "Tu choisis le club que tu vises",
      text: `Par catégorie, par ville ou par région. Une division au-dessus ou cinq, c’est toi qui décides. ${reach}, et ça monte chaque semaine.`,
    },
    {
      title: "Tu vois qui décide",
      text: "Entraîneur, responsable de catégorie, recruteur, directeur sportif : tu sais enfin à qui écrire.",
    },
    {
      title: "Tu débloques son numéro",
      text: "Téléphone ou e-mail, vérifié. Tu l’appelles dès maintenant.",
    },
  ];
  return (
    <div className="lp sp is-airy">
      <a className="lp-skip" href="#main-content">
        Aller au contenu
      </a>
      <LandingRedirect />
      <LandingMotion />
      {trialsIn !== null && (
        <p className="lp-urgency" role="note">
          <span aria-hidden="true">⏳ </span>
          <strong>J-{trialsIn}</strong> avant les détections de mars.
          <span className="lp-urgency-more"> Les coachs remplissent leurs listes maintenant.</span>
        </p>
      )}
      <header className="lp-nav">
        <div className="lp-wrap">
          <a className="lp-logo" href="/" aria-label="NextMoov, accueil">
            <Logo />
          </a>
          <nav aria-label="Navigation principale">
            <a className="lp-link" href="#comment">
              Comment ça marche
            </a>
            <a className="lp-link" href="#clubs">
              Clubs
            </a>
            {testimonials.length > 0 && (
              <a className="lp-link" href="#temoignages">
                Témoignages
              </a>
            )}
            <a className="lp-link" href="#tarifs">
              Tarifs
            </a>
          </nav>
          <div className="lp-nav-end">
            <LandingAccount />
            <a className="sp-cta is-small" href={FIND}>
              Choisis ton club<span className="is-wide"> de rêve</span>
            </a>
          </div>
        </div>
      </header>

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData()).replace(/</g, "\\u003c") }}
      />
      <main id="main-content">
        <section className="sp-hero">
          {heroFilm ? (
            // First frame of the film: shown while it loads, and alone when motion is turned down.
            <picture className="is-film">
              <img src="/images/vente/hero-film.webp?v=3" width={1600} height={900} alt="" fetchPriority="high" />
            </picture>
          ) : (
            <picture>
              <source media="(max-width: 760px)" srcSet="/images/vente/hero-phone.webp" />
              <img src="/images/vente/hero.webp" width={1920} height={1080} alt="" fetchPriority="high" />
            </picture>
          )}
          {heroFilm && (
            // The film waits until the page is drawn (see LandingMotion): its picture stands meanwhile.
            <video
              className="sp-hero-film"
              muted
              loop
              playsInline
              preload="none"
              poster="/images/vente/hero-film.webp?v=3"
              data-film="/images/vente/hero-film.mp4?v=3"
              aria-hidden="true"
              tabIndex={-1}
            />
          )}
          <div className="lp-wrap">
            <div className="sp-hero-copy">
              <h1>
                Signe enfin <span>au niveau que tu mérites.</span>
              </h1>
              <p className="sp-hero-sub">
                Écris directement aux coachs des clubs que tu vises. Obtiens ton essai pour la saison prochaine.
              </p>
            </div>
            <HeroFinder total={clubs.length} reach={reach} tiers={heroTiers} emblems={emblems} />
            <div className="sp-present">
              <p>{reach}</p>
              {/* Crests of the Réseau in a slow endless row. The second copy only closes the loop. */}
              <div className="sp-marquee">
                {/* Same pace whatever the number of crests: 64 pixels a second. */}
                <div className="sp-marquee-track" style={{ animationDuration: `${Math.round((rowCrests.length * 56) / 64)}s` }}>
                  {[0, 1].map((copy) => (
                    <ul key={copy} aria-hidden={copy === 1 || undefined}>
                      {rowCrests.map((club, i) => (
                        <li key={club.id}>
                          {/* Only the first crests are on screen when the page opens: the others
                              load as the row brings them near, the second copy much later. */}
                          <img
                            src={club.logo}
                            width={96}
                            height={96}
                            alt={copy === 0 ? club.name : ""}
                            title={club.name}
                            decoding="async"
                            loading={copy === 0 && i < 16 ? "eager" : "lazy"}
                            fetchPriority="low"
                          />
                        </li>
                      ))}
                    </ul>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="sp-pain" aria-labelledby="pain-title">
          <div className="lp-wrap">
            <h2 id="pain-title" data-reveal>
              Tu as le niveau mais personne en dehors de ton club ne le voit.
            </h2>
            <ol className="sp-facts">
              {pains.map((text, i) => (
                <li key={text}>
                  <span aria-hidden="true">0{i + 1}</span>
                  <p>{text}</p>
                </li>
              ))}
            </ol>
            <p className="sp-turn" data-reveal>
              Et à la fin, ceux qui signent, ce n’est pas toujours les meilleurs.{" "}
              <span>C’est ceux qui ont débloqué les bons contacts.</span>
            </p>
          </div>
        </section>

        <section className="sp-block sp-net is-light" aria-labelledby="net-title">
          <div className="lp-wrap">
            <div className="sp-net-copy" data-reveal>
              <h2 id="net-title">Dans le foot, le réseau décide de tout. Et toi, tu n’en as pas.</h2>
              <p>Si tu coches pas toutes les cases, tu t’empêches de réussir.</p>
              <p>
                Et t’y peux rien : le réseau, ça se travaille pas à l’entraînement. Tu peux bosser dix fois plus
                que les autres, ça te donnera jamais le numéro d’un directeur sportif.
              </p>
              <Join />
            </div>
            <div className="sp-check" data-reveal style={{ "--d": "90ms" } as React.CSSProperties}>
              <p className="sp-check-lead">Il y a quatre façons d’avoir du réseau :</p>
              <ul>
                {networkWays.map((way) => (
                  <li key={way}>
                    <i aria-hidden="true" />
                    {way}
                  </li>
                ))}
              </ul>
              <div className="sp-check-us">
                <i aria-hidden="true">
                  <Check size={18} strokeWidth={3} />
                </i>
                <p>
                  <small>C’est exactement ce qu’on a construit.</small>
                  Le réseau que t’as pas, en accès direct.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="sp-flow" id="comment" aria-labelledby="how-title">
          <div className="lp-wrap">
            <HowFlow
              head={
                <header data-reveal>
                  <span className="sp-kicker">Comment ça marche</span>
                  <h2 id="how-title">Trois étapes, et tu débloques le contact.</h2>
                </header>
              }
              foot={
                <div className="sp-how-cta" data-reveal>
                  <Join />
                  <p>Chercher est gratuit. L’abonnement t’ouvre l’espace membre et te donne tes Moovs pour débloquer les contacts.</p>
                </div>
              }
              steps={how}
              shots={["app-reseau", "app-contacts", "app-contact"]}
              list={[stepClub, ...stepClubs].filter(Boolean).slice(0, 4).map(flowClub)}
              club={flowClub(stepClub)}
              roles={stepRoles}
              count={clubs.length}
            />
          </div>
        </section>

        <section className="sp-feature sp-clubs" id="clubs">
          <div className="lp-wrap">
            <div className="sp-copy" data-reveal>
              <span className="sp-kicker">Les clubs</span>
              <h2>Des clubs dans toute la France, et au-delà.</h2>
              <p>Cherche par catégorie, ville ou région, et ouvre la fiche du club pour voir qui y travaille.</p>
              <dl className="sp-stats" aria-label="Le réseau en chiffres">
                <div>
                  <dd data-count={clubs.length}>{clubs.length}</dd>
                  <dt>clubs</dt>
                </div>
                <div>
                  <dd data-count={contacts.length}>{contacts.length}</dd>
                  <dt>contacts</dt>
                </div>
                <div>
                  <dd data-count={regions}>{regions}</dd>
                  <dt>régions</dt>
                </div>
              </dl>
              <Join />
            </div>
            <div className="sp-reels" data-reveal style={{ "--d": "90ms" } as React.CSSProperties} aria-label={`${crests.length} clubs du Réseau`} role="img">
              {[0, 1, 2].map((column) => {
                const reel = crests.filter((_, i) => i % 3 === column).slice(0, REEL);
                const pace = ([46, 58, 52][column] * reel.length) / Math.max(1, Math.ceil(crests.length / 3));
                return (
                  <div key={column} className="sp-reel" aria-hidden="true">
                    <ul style={{ animationDuration: `${Math.max(12, Math.round(pace))}s` }}>
                      {[...reel, ...reel].map((club, i) => (
                        <li key={`${club.id}-${i}`}>
                          <img src={club.logo} width={96} height={96} alt="" loading="lazy" decoding="async" />
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        <section className="sp-block sp-not is-light" aria-labelledby="not-title">
          <div className="lp-wrap">
            <h2 id="not-title" data-reveal>
              Ce que NextMoov n’est pas.
            </h2>
            <table className="sp-table" data-reveal>
              <thead>
                <tr>
                  <td />
                  <th scope="col">Ailleurs</th>
                  <th scope="col">
                    <Logo />
                  </th>
                </tr>
              </thead>
              <tbody>
                {nots.map((item) => (
                  <tr key={item.label}>
                    <th scope="row">
                      {item.label}
                      {item.price && <span>{item.price}</span>}
                    </th>
                    <td>
                      <X size={14} aria-hidden="true" />
                      {item.them}
                    </td>
                    <td>
                      <Check size={14} strokeWidth={3} aria-hidden="true" />
                      {item.us}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="sp-table-foot" data-reveal>
              <p>
                NextMoov, c’est la possibilité de prendre enfin en main ta visibilité et de{" "}
                <span>débloquer le contact de celui qui décide, dans le club que tu vises.</span>
              </p>
              <Join />
            </div>
          </div>
        </section>

        {testimonials.length > 0 && (
          <section className="sp-block" id="temoignages">
            <div className="lp-wrap">
              <header className="sp-center" data-reveal>
                <span className="sp-kicker">Témoignages</span>
                <h2>
                  Ce que disent <span>nos joueurs.</span>
                </h2>
                <p>Des retours concrets de joueurs qui utilisent NextMoov.</p>
              </header>
              <ul className="sp-people is-video">
                {testimonials.map((t) => (
                  <li key={t.name}>
                    <img src={t.poster} alt="" loading="lazy" />
                    <a href={t.video} aria-label={`Voir le témoignage de ${t.name}`}>
                      <Play size={28} aria-hidden="true" />
                    </a>
                    <h3>{t.name}</h3>
                    <p>« {t.quote} »</p>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        )}

        <section className="sp-block" id="fondateurs">
          <div className="lp-wrap">
            <header className="sp-center" data-reveal>
              <span className="sp-kicker">L’équipe</span>
              <h2>
                Les <span>fondateurs.</span>
              </h2>
              <p>Trois passionnés de football, une même mission : aider les joueurs à faire leur move.</p>
            </header>
            <ul className="sp-people is-story">
              {founders.map((f, i) => (
                <li key={f.name} data-reveal style={{ "--d": `${i * 80}ms` } as React.CSSProperties}>
                  <img src={f.photo} width={960} height={720} alt={`${f.name}, ${f.role.toLowerCase()} de NextMoov`} loading="lazy" />
                  <div className="sp-founder">
                    <h3>{f.name}</h3>
                    <em>{f.role}</em>
                    <blockquote>« {f.quote} »</blockquote>
                    {f.story.map((text) => (
                      <p key={text.slice(0, 24)}>{text}</p>
                    ))}
                    <p className="sp-founder-take">
                      <ArrowRight size={16} aria-hidden="true" />
                      <span>{f.take}</span>
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="sp-block sp-vow" aria-labelledby="vow-title">
          <div className="lp-wrap" data-reveal>
            <span className="sp-kicker">Ce qu’on ne te promettra jamais</span>
            <h2 id="vow-title" className="sp-vow-line">
              On ne te promet pas <span className="sp-strike">une signature.</span>
            </h2>
            <p className="sp-vow-box">
              <Check size={18} aria-hidden="true" />
              <span>
                Ce qu’on te garantit : le contact direct de la personne qui décide, dans le club que tu vises.
              </span>
            </p>
          </div>
        </section>

        <section className="lp-section is-light" id="tarifs">
          <div className="lp-wrap">
            <header className="lp-head" data-reveal>
              <span className="sp-kicker">Tarifs</span>
              <h2>Moins d’1 € le numéro du coach qui peut changer ta trajectoire.</h2>
            </header>
            <div className="lp-plans">
              {planIds.map((id, index) => {
                const offer = plans[id];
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
                      {pricePerNumber(id)} <small>par numéro de coach</small>
                    </p>
                    <p className="lp-price-month">
                      {formatPrice(offer.priceCents)} / mois · {numbersOf(id)} numéros
                    </p>
                    <ul>
                      <li>
                        <Check size={16} aria-hidden="true" />
                        {numbersOf(id)} numéros de coachs chaque mois
                      </li>
                      <li>
                        <Check size={16} aria-hidden="true" />
                        Numéros vérifiés, Moov rendu si un contact est faux
                      </li>
                      <li>
                        <Check size={16} aria-hidden="true" />
                        Sans engagement
                      </li>
                    </ul>
                    <a className={`lp-btn ${id === "medium" ? "" : "lp-btn-quiet"}`} href={FIND}>
                      {CTA_PLANS}
                      <ArrowRight size={16} aria-hidden="true" />
                    </a>
                    <small className="lp-plan-note">Tu choisis ton offre après avoir trouvé ton contact</small>
                  </article>
                );
              })}
            </div>
            <div className="lp-after" data-reveal>
              <h3>Ce qui se passe quand tu débloques un contact</h3>
              <ol>
                {after.map((step) => (
                  <li key={step.when}>
                    <b>{step.when}</b>
                    <p>{step.text}</p>
                  </li>
                ))}
              </ol>
            </div>
            <p className="lp-saving-note">
              Sans engagement, résiliable à tout moment. Paiement sécurisé par Stripe. Pas de carte bancaire ? Tu peux envoyer le lien de
              paiement à tes parents.
            </p>
          </div>
        </section>

        <section className="lp-section is-light" id="faq">
          <div className="lp-wrap lp-faq" data-reveal>
            <h2>Les questions qu’on nous pose.</h2>
            <div>
              {faq.map(({ q, a }) => (
                <details key={q}>
                  <summary>{q}</summary>
                  <p>{a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="sp-last">
          <img src="/images/football-dusk.webp" width={1536} height={1024} alt="" loading="lazy" />
          <div className="lp-wrap" data-reveal>
            <h2>Arrête d’attendre qu’on te repère.</h2>
            <p>Les clubs ne viendront pas te recruter. Mais leur porte est à un Moov.</p>
            <Join label={CTA_LAST} />
          </div>
        </section>

      </main>

      <footer className="lp-footer">
        <div className="lp-wrap">
          <Logo />
          <p>
            NextMoov n’est lié à aucun des clubs cités et ne garantit ni réponse, ni
            essai, ni signature. Paiement sécurisé par Stripe. Édité par {publisher.person}, EI ({publisher.tradeName}).
          </p>
          <LegalLinks />
        </div>
      </footer>
    </div>
  );
}
