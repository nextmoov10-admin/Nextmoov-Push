import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { test, expect, freeAccount, mockBilling, type MockAccount } from "./fixtures";
import { signIn } from "./mock-session";

type Row = { kind: string; id: string; data: Record<string, unknown>; hidden: boolean; updated_at: string };

/** Signed-in admin, with the admin routes answered in the browser. */
async function mockAdmin(page: Page, { admin = true } = {}) {
  const state = {
    pilot: null as unknown as {
      gifts: Record<string, unknown>[];
      promos: Record<string, unknown>[];
      engine: Record<string, unknown>[];
    },
    rows: [] as Row[],
    posts: [] as Record<string, unknown>[],
    reviews: [] as Record<string, unknown>[],
    queue: {
      clubs: [
        { club_key: "stade-d-armor", name: "Stade d’Armor", region: "Bretagne", site: "https://stade-armor.example.org/", logo_url: null, platform: "wordpress", status: "ok", pages: 8, note: "", last_crawl: "2026-10-22T03:00:00Z", inCatalogue: true, logo: null, country: "France", city: "Rennes", origin: "liste" },
        { club_key: "fc-ferme", name: "FC Fermé", region: "Bretagne", site: "https://fc-ferme.example.org/", logo_url: null, platform: null, status: "blocked", pages: 0, note: "protection anti-robot (403)", last_crawl: "2026-10-22T03:10:00Z", inCatalogue: false, logo: null, country: "France", city: "", origin: "liste" },
      ],
      findings: [
        { id: "f1", club_key: "stade-d-armor", kind: "phone", value: "06 39 98 00 11", mobile: true, person_name: "Paul Durand", role_raw: "Entraîneur U17", source_url: "https://stade-armor.example.org/staff", methods: ["tel_mailto", "ia", "accord"], score: 0.8 },
        { id: "f2", club_key: "stade-d-armor", kind: "email", value: "tresorier@stade-armor.example.org", mobile: false, person_name: "", role_raw: "Trésorier", source_url: "https://stade-armor.example.org/bureau", methods: ["regex", "ia", "accord"], score: 0.5 },
      ],
      offers: [
        { id: "o1", club_key: "stade-d-armor", title: "Journée de détection U17", excerpt: "Le club organise une journée de détection pour les joueurs nés en 2010 et 2011.", date_text: "14 juin 2027", source_url: "https://stade-armor.example.org/detection" },
      ],
      countries: ["France"],
      allCountries: ["France", "Belgique", "Espagne"],
      totals: { pending: 2, approved: 5, rejected: 1 },
    },
  };
  await signIn(page);
  await page.route("**/api/account/", (route) => route.fulfill({ json: { admin } }));
  await page.route("**/api/admin/private/**", (route) =>
    route.fulfill({
      json: route.request().url().includes("kind=guide")
        ? { paragraphs: ["Premier paragraphe.", "Second paragraphe."] }
        : { name: "Camille Test", email: "camille@example.com", phone: "", source: "" },
    }),
  );
  await page.route(/\/api\/admin\/findings\//, (route) => {
    if (route.request().method() === "POST") {
      const { view: _view, ...body } = route.request().postDataJSON() as Record<string, unknown>;
      state.reviews.push(body);
      if (body.action === "set-countries") state.queue.countries = body.countries as string[];
      state.queue = {
        ...state.queue,
        offers: state.queue.offers.filter((o) => o.id !== body.id),
        findings: state.queue.findings.filter((f) => f.id !== body.id),
        totals: {
          ...state.queue.totals,
          pending: state.queue.findings.filter((f) => f.id !== body.id).length,
        },
      };
    }
    return route.fulfill({ json: state.queue });
  });
  // The piloting tabs: figures, players, promotion codes and the search engine.
  const day = (i: number) => new Date(Date.now() - (729 - i) * 86_400_000).toISOString().slice(0, 10);
  const days = Array.from({ length: 730 }, (_, i) => ({
    day: day(i), signups: i > 700 ? 2 : 0, movesBought: 0, movesAllowed: i === 720 ? 20 : 0, movesGiven: 0,
    movesSpent: i > 720 ? 3 : 0, movesRefunded: 0, unlocks: i > 720 ? 3 : 0, applications: 0, spenders: i > 720 ? 1 : 0,
    revenueCents: i === 720 ? 1499 : 0, subscriptionCents: i === 720 ? 1499 : 0, packCents: 0, refundCents: 0,
    payments: i === 720 ? 1 : 0, newSubscriptions: i === 720 ? 1 : 0, endedSubscriptions: 0,
  }));
  await page.route("**/api/admin/stats/**", (route) =>
    route.fulfill({
      json: {
        generatedAt: new Date().toISOString(), stripeMode: "test", stripeOk: true, days,
        now: { accounts: 58, active7: 12, active30: 31, profiles: 40, subscribers: 3, byPlan: { starter: 1, medium: 2, premium: 0 }, endingSoon: 1, pastDue: 0, mrrCents: 2998, movesOutstanding: 44, movesOutstandingPlayers: 5, pendingOrders: 2, reportsPending: 1, removalsPending: 0, clubs: 129, contacts: 340, opportunities: 4, findingsPending: 2 },
        ever: { revenueCents: 1499, refundCents: 0, payingPlayers: 1, movesSpent: 27, movesCredited: 71, spenders: 4, unlocks: 27, applications: 0, reports: 1, refundedReports: 0 },
        windows: Object.fromEntries(["7", "30", "90", "365", "730"].map((k) => [k, { spent: 27, spenders: 4, signups: 58 }])),
        top: { contacts: [{ id: "c1", label: "Entraîneur U17", club: "Stade d’Armor", n: 6 }], clubs: [{ id: "k1", label: "Stade d’Armor", n: 9 }], opportunities: [] },
      },
    }),
  );
  const pilot = {
    gifts: [] as Record<string, unknown>[],
    promos: [] as Record<string, unknown>[],
    engine: [] as Record<string, unknown>[],
    control: { paused: false, pauseSeconds: 15, priority: [] as string[], discoverNow: false, aiDailyUsd: 10 },
  };
  await page.route("**/api/admin/players/**", (route) => {
    if (route.request().method() === "POST") {
      pilot.gifts.push(route.request().postDataJSON());
      return route.fulfill({ json: { ok: true } });
    }
    return route.fulfill({
      json: {
        players: [
          { id: "11111111-1111-4111-8111-111111111111", email: "lea@example.com", createdAt: "2026-11-02T10:00:00Z", lastSignInAt: new Date().toISOString(), plan: "medium", status: "active", periodEnd: "2026-12-20T10:00:00Z", cancelAtPeriodEnd: false, balance: 14, spent: 6, bought: 0, unlocked: 6, applications: 0, hasProfile: true, role: null, confirmed: true },
          { id: "22222222-2222-4222-8222-222222222222", email: "tom@example.com", createdAt: "2026-10-12T10:00:00Z", lastSignInAt: null, plan: null, status: null, periodEnd: null, cancelAtPeriodEnd: false, balance: 0, spent: 0, bought: 0, unlocked: 0, applications: 0, hasProfile: false, role: null, confirmed: false },
        ],
        owner: true,
      },
    });
  });
  const trafficDay = (ago: number, visitors: number, sources: Record<string, number>, steps: Record<string, number> = {}) => ({
    // The tests run on a fixed day (see fixtures): the days are counted back from it.
    day: new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date(Date.parse("2026-10-23T12:00:00.000Z") - ago * 86_400_000)),
    views: visitors * 3, visitors, sources, pages: { "/": visitors * 2, "/decouvrir/": visitors }, campaigns: ago === 0 ? { lancement: 4 } : {}, steps,
  });
  await page.route("**/api/admin/traffic/", (route) =>
    route.fulfill({ json: { days: [trafficDay(3, 10, { Google: 6, "Accès direct": 4 }), trafficDay(0, 20, { Instagram: 12, Google: 8 }, { vente: 20, parcours: 10, acces: 4, compte: 3, paye: 1 })] } }),
  );
  const promoRow = (code: string, active = true) => ({ id: `promo_${code}`, code, active, percentOff: 20, amountOffCents: null, duration: "once", months: null, used: 3, max: 50, expiresAt: null, firstPurchaseOnly: false, createdAt: "2026-11-20T10:00:00Z" });
  await page.route("**/api/admin/promos/", (route) => {
    if (route.request().method() === "GET") return route.fulfill({ json: { promos: [promoRow("BIENVENUE")] } });
    const body = route.request().postDataJSON() as Record<string, unknown>;
    pilot.promos.push(body);
    return route.fulfill({ json: { promo: body.action === "create" ? promoRow(body.code as string) : promoRow("BIENVENUE", body.action === "resume") } });
  });
  await page.route("**/api/admin/engine/", (route) => {
    if (route.request().method() === "POST") {
      const body = route.request().postDataJSON() as Record<string, unknown>;
      pilot.engine.push(body);
      if (body.action === "pause" || body.action === "resume") pilot.control.paused = body.action === "pause";
      if (body.action === "pace") pilot.control.pauseSeconds = body.seconds as number;
      if (body.action === "budget") pilot.control.aiDailyUsd = body.dollars as number;
      if (body.action === "discover") pilot.control.discoverNow = true;
      if (body.action === "visit") pilot.control.priority = [...pilot.control.priority, body.club as string];
      return route.fulfill({ json: { control: pilot.control } });
    }
    return route.fulfill({
      json: {
        control: pilot.control,
        beat: { at: new Date().toISOString(), state: "visiting", club: "stade-d-armor", due: 40, ai: { usd: 3.2, limit: 10 }, progress: { France: { read: 343, total: 682 }, Belgique: { read: 144, total: 144 } } },
        journal: [{ at: new Date().toISOString(), club: "stade-d-armor", status: "ok", pages: 8, found: 4, added: 2, offers: 1, note: "" }],
        sites: { queued: 12, ok: 310, empty: 420, blocked: 30, error: 9, listed: 100 },
        found: { day: 18, week: 96 },
        visitedDay: 240,
      },
    });
  });
  Object.assign(state, { pilot });
  await page.route("**/api/admin/content/", (route) => {
    if (route.request().method() === "GET") return route.fulfill({ json: { rows: state.rows } });
    const body = route.request().postDataJSON() as Record<string, unknown>;
    state.posts.push(body);
    const id = (body.id as string) ?? `new-${state.posts.length}`;
    const kind = body.kind as string;
    const others = state.rows.filter((r) => !(r.kind === kind && r.id === id));
    const old = state.rows.find((r) => r.kind === kind && r.id === id);
    if (body.action === "delete") state.rows = others;
    else
      state.rows = [
        {
          kind,
          id,
          data: (body.data as Record<string, unknown>) ?? old?.data ?? {},
          hidden: body.action === "hide" ? true : body.action === "show" ? false : (old?.hidden ?? false),
          updated_at: "2026-10-23T12:00:00Z",
        },
        ...others,
      ];
    return route.fulfill({ json: { id, rows: state.rows } });
  });
  return state;
}

const violations = async (page: Page) =>
  (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze()).violations.map(
    (v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) }),
  );

test("The admin screen is closed to visitors and to players", async ({ page }) => {
  await page.goto("/admin/");
  await expect(page.getByRole("heading", { name: "Connecte-toi pour continuer." })).toBeVisible();
  await mockAdmin(page, { admin: false });
  await page.goto("/admin/");
  await expect(page.getByRole("heading", { name: "Accès réservé à l’équipe." })).toBeVisible();
  await expect(page.getByRole("button", { name: /Ajouter/ })).toHaveCount(0);
});

test("An admin publishes, hides and deletes an opportunity", async ({ page }) => {
  const state = await mockAdmin(page);
  await page.goto("/admin/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Tableau de bord");
  await page.getByRole("tab", { name: /Opportunités/ }).click();
  await expect(page.getByText("Essai pour un milieu central")).toBeVisible();
  expect(await violations(page)).toEqual([]);

  await page.getByRole("button", { name: "Ajouter une opportunité" }).click();
  const form = page.getByRole("dialog");
  await expect(form.getByLabel("Titre")).toBeFocused();
  await form.getByLabel("Titre").fill("Détection U17 à Rennes");
  await form.getByLabel("Club ou organisateur").fill("Stade d’Armor");
  await form.getByLabel("Ville").fill("Rennes");
  await form.getByLabel("Région").fill("Bretagne");
  await form.getByLabel("Niveau").fill("Régional 1");
  await form.getByLabel("Poste recherché").fill("Tous postes");
  await form.getByLabel("Date affichée").fill("12 mai");
  await form.getByLabel("Clôture des candidatures").fill("2027-05-01");
  await form.getByLabel("Description").fill("Une matinée de détection ouverte aux joueurs U17.");
  await form.getByLabel("Critères").fill("Né en 2010 ou 2011\n\nLicencié en club");
  await form.getByRole("button", { name: "Stage" }).click();
  expect(await violations(page)).toEqual([]);
  await form.getByRole("button", { name: "Publier" }).click();

  await expect(page.getByRole("status").filter({ hasText: "Opportunité enregistrée" })).toBeVisible();
  await expect(form).toBeHidden();
  const sent = state.posts[0] as { action: string; kind: string; id?: string; data: Record<string, unknown> };
  expect(sent).toMatchObject({ action: "save", kind: "opportunity" });
  expect(sent.id).toBeUndefined();
  expect(sent.data).toMatchObject({
    title: "Détection U17 à Rennes",
    cost: 3,
    spots: 5,
    image: "/images/opportunity-camp.webp",
    type: "Essai en club",
  });
  // The last day ends at 23:59 in France, whatever the computer's time zone.
  expect(sent.data.closesAt).toBe("2027-05-01T21:59:00.000Z");

  const line = page.getByRole("button", { name: /Détection U17 à Rennes/ });
  await expect(line).toContainText("Ajouté");
  await line.click();
  await expect(form.getByLabel("Titre")).toHaveValue("Détection U17 à Rennes");
  await form.getByRole("button", { name: "Masquer" }).click();
  await expect(line).toContainText("Masqué");
  await line.click();
  await form.getByRole("button", { name: "Supprimer" }).click();
  await form.getByRole("button", { name: "Confirmer" }).click();
  await expect(line).toHaveCount(0);
  expect(state.posts.map((p) => p.action)).toEqual(["save", "hide", "delete"]);
});

test("An admin adds a contact to a club, coordinates included", async ({ page }) => {
  const state = await mockAdmin(page);
  await page.goto("/admin/");
  await page.getByRole("tab", { name: /Réseau/ }).click();
  await page.getByRole("searchbox").fill("armor");
  await page.getByRole("button", { name: /Stade d’Armor/ }).click();
  const form = page.getByRole("dialog");
  await expect(form.getByLabel("Nom du club")).toHaveValue("Stade d’Armor");
  await form.getByRole("button", { name: "Ajouter un contact" }).click();
  await expect(form.getByRole("heading", { name: "Ajouter un contact" })).toBeVisible();
  await form.getByLabel("Fonction").fill("Entraîneur U17");
  await form.getByLabel("E-mail", { exact: true }).fill("coach@example.com");
  expect(await violations(page)).toEqual([]);
  await form.getByRole("button", { name: "Publier" }).click();
  // Back on the club, with its new contact.
  await expect(form.getByRole("button", { name: /Entraîneur U17/ })).toContainText("Ajouté");
  expect(state.posts[0]).toMatchObject({
    action: "save",
    kind: "contact",
    data: { clubId: "stade-d-armor", role: "Entraîneur U17", tier: "classic", cost: 2, channel: "email" },
    secret: { email: "coach@example.com" },
  });
  // An existing contact opens with its coordinates.
  await form.getByRole("button", { name: /Entraîneur U17/ }).click();
  await expect(form.getByLabel("Nom de la personne")).toHaveValue("Camille Test");
  await page.keyboard.press("Escape");
  await expect(form).toBeHidden();
});

test("An admin creates an agents' agency with its players and championships", async ({ page }) => {
  const state = await mockAdmin(page);
  await page.goto("/admin/");
  await page.getByRole("tab", { name: /Réseau/ }).click();
  await page.getByRole("button", { name: "Ajouter un club" }).click();
  const form = page.getByRole("dialog");
  await form.getByLabel("Type").selectOption({ label: "Agence d’agents" });
  await form.getByLabel("Nom de l’agence").fill("Agence Test");
  await form.getByLabel("Région", { exact: true }).fill("Bretagne");
  await form.getByLabel("Nombre de joueurs représentés").fill("42");
  await form.getByLabel("Ligue 3", { exact: true }).check();
  await form.getByLabel("Régional 1").check();
  // A club's fields make no sense for an agency.
  await expect(form.getByLabel("Catégories")).toHaveCount(0);
  expect(await violations(page)).toEqual([]);
  await form.getByRole("button", { name: "Créer l’agence" }).click();
  await expect.poll(() => state.posts[0]).toMatchObject({
    action: "save",
    kind: "club",
    data: { name: "Agence Test", region: "Bretagne", kind: "agency", players: "42", championships: ["national", "regional-1"] },
  });
});

test("An admin edits a guide with its text", async ({ page }) => {
  const state = await mockAdmin(page);
  await page.goto("/admin/");
  await page.getByRole("tab", { name: /Vestiaire/ }).click();
  await page.getByRole("button", { name: /Un CV de joueur clair/ }).click();
  const form = page.getByRole("dialog");
  await expect(form.getByLabel("Texte du guide")).toHaveValue("Premier paragraphe.\n\nSecond paragraphe.");
  await form.getByLabel("Texte du guide").fill("Un.\n\nDeux.\n\n\nTrois.");
  await form.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("button", { name: /Un CV de joueur clair/ })).toContainText("Modifié");
  expect(state.posts[0]).toMatchObject({
    action: "save",
    kind: "guide",
    id: "cv",
    secret: { paragraphs: ["Un.", "Deux.", "Trois."] },
  });
});

test("What the team publishes shows in the app", async ({ page }) => {
  await page.route("**/api/content/", (route) =>
    route.fulfill({
      json: {
        opportunities: [
          {
            id: "opp-rennes",
            title: "Détection U17 à Rennes",
            club: "Stade d’Armor",
            initials: "SA",
            type: "Stage",
            region: "Bretagne",
            city: "Rennes",
            level: "Régional 1",
            position: "Tous postes",
            cost: 3,
            spots: 5,
            date: "12 mai",
            closesAt: "2027-05-01T21:59:00.000Z",
            image: "/images/opportunity-camp.webp",
            color: "mint",
            description: "Une matinée de détection ouverte aux joueurs U17.",
            criteria: ["Né en 2010 ou 2011"],
          },
        ],
        clubs: [],
        contacts: [],
        guides: [
          {
            id: "guide-sommeil",
            tag: "RÉCUPÉRATION",
            category: "physique",
            title: "Bien dormir la veille d’un match.",
            duration: "3 min",
            color: "blue",
            intro: "Le sommeil est ton premier entraînement invisible.",
          },
        ],
        hidden: { opportunity: ["opp-1"], club: [], contact: [], guide: ["cv"] },
      },
    }),
  );
  await page.goto("/app/#opportunities");
  await expect(page.getByText("Détection U17 à Rennes").first()).toBeVisible();
  await expect(page.getByText("Essai pour un milieu central")).toHaveCount(0);
  await page.goto("/app/#guides");
  await expect(page.getByText("Bien dormir la veille d’un match.").first()).toBeVisible();
  await expect(page.getByText("Un CV de joueur clair, en une seule page.")).toHaveCount(0);
});

test("The app starts on its built-in catalogue when the content service is down", async ({ page }) => {
  await page.route("**/api/content/", (route) => route.fulfill({ status: 503, json: {} }));
  await page.goto("/app/#opportunities");
  await expect(page.getByText("Essai pour un milieu central").first()).toBeVisible();
});

test("The door to the admin screen shows to an admin, and only to an admin", async ({ page }) => {
  const billing = await mockBilling(page, { ...freeAccount, admin: true } as MockAccount);
  await page.goto("/app/#profile");
  // Side menu on a computer, profile page on a phone.
  const door = page.getByRole("link", { name: "Espace admin" });
  await expect(door).toHaveCount(1);
  await expect(door).toHaveAttribute("href", "/admin/");
  billing.account = freeAccount;
  await page.reload();
  await expect(page.getByRole("button", { name: /^Portefeuille : 7 Moves/ })).toBeVisible();
  await expect(door).toHaveCount(0);
});

test("An admin checks what the scraper found, validates and rejects", async ({ page }) => {
  const state = await mockAdmin(page);
  await page.goto("/admin/");
  const tab = page.getByRole("tab", { name: /À vérifier/ });
  await expect(tab).toContainText("2");
  await tab.click();
  const club = page.getByRole("region", { name: "Stade d’Armor" });
  await expect(club).toContainText("déjà dans le Réseau");
  const coach = club.getByRole("listitem").filter({ hasText: "06 39 98 00 11" });
  await expect(coach).toContainText("Mobile");
  await expect(coach.getByRole("link", { name: /voir la page source/ })).toHaveAttribute(
    "href",
    "https://stade-armor.example.org/staff",
  );
  // The sorting rules show before anything is published.
  await expect(coach).toContainText("Dans l’app : Entraîneur U17 · Premium · 1 Move");
  const treasurer = club.getByRole("listitem").filter({ hasText: "tresorier@" });
  await expect(treasurer).toContainText("Hors sujet");
  await expect(treasurer.getByRole("button", { name: "Valider" })).toBeDisabled();
  expect(await violations(page)).toEqual([]);

  await coach.getByLabel("Fonction").fill("Responsable des jeunes");
  await expect(coach).toContainText("Dans l’app : Responsable des jeunes · Premium · 1 Move");
  await coach.getByRole("button", { name: "Valider" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Contact validé" })).toBeVisible();
  await expect(coach).toHaveCount(0);
  await treasurer.getByRole("button", { name: "Rejeter" }).click();

  // An announcement opens the opportunity form already filled, and leaves the queue once published.
  await expect(club).toContainText("Date repérée : 14 juin 2027");
  await club.getByRole("button", { name: "Créer l’opportunité" }).click();
  const form = page.getByRole("dialog");
  await expect(form.getByLabel("Titre")).toHaveValue("Journée de détection U17");
  await expect(form.getByLabel("Club ou organisateur")).toHaveValue("Stade d’Armor");
  await expect(form.getByLabel("Région")).toHaveValue("Bretagne");
  await expect(form.getByLabel("Date affichée")).toHaveValue("14 juin 2027");
  await form.getByLabel("Ville").fill("Rennes");
  await form.getByLabel("Niveau").fill("Régional 1");
  await form.getByLabel("Poste recherché").fill("Tous postes");
  await form.getByLabel("Clôture des candidatures").fill("2027-06-10");
  await form.getByRole("button", { name: "Publier" }).click();
  await expect(page.getByText("Rien à vérifier pour l’instant")).toBeVisible();
  expect(state.posts.at(-1)).toMatchObject({ action: "save", kind: "opportunity", data: { title: "Journée de détection U17" } });
  expect(state.reviews).toEqual([
    { action: "approve", id: "f1", role: "Responsable des jeunes", name: "Paul Durand" },
    { action: "reject", id: "f2" },
    { action: "offer-done", id: "o1" },
  ]);

  // The team points the scraper at another country.
  await expect(page.getByRole("checkbox", { name: "France" })).toBeChecked();
  // The box follows the server's answer, not the click.
  await page.getByRole("checkbox", { name: "Espagne" }).click();
  await expect(page.getByRole("checkbox", { name: "Espagne" })).toBeChecked();
  expect(state.reviews.at(-1)).toEqual({ action: "set-countries", countries: ["France", "Espagne"] });

  // The sites the scraper follows, with what happened on each.
  await page.getByText(/Sites suivis par le moteur/).click();
  await expect(page.getByText("protection anti-robot (403)")).toBeVisible();
  await page.getByRole("button", { name: "Ajouter un site à explorer" }).click();
  await page.getByLabel("Nom du club").fill("US Nouvelle");
  await page.getByLabel("Région").fill("Bretagne");
  await page.getByLabel("Adresse du site officiel").fill("https://us-nouvelle.example.org");
  await page.getByRole("button", { name: "Ajouter", exact: true }).click();
  // The request leaves after the click returns.
  await expect.poll(() => state.reviews.at(-1)).toEqual({
    action: "add-site",
    name: "US Nouvelle",
    region: "Bretagne",
    site: "https://us-nouvelle.example.org",
    kind: "club",
  });
  // An agents' agency is followed the same way, under its own type.
  await page.getByRole("button", { name: "Ajouter un site à explorer" }).click();
  await page.getByLabel("Type de site").selectOption({ label: "Agence d’agents" });
  await page.getByLabel("Nom de l’agence").fill("Agence Test");
  await page.getByLabel("Région").fill("Bretagne");
  await page.getByLabel("Adresse du site officiel").fill("https://agence-test.example.org");
  await page.getByRole("button", { name: "Ajouter", exact: true }).click();
  await expect.poll(() => state.reviews.at(-1)).toMatchObject({ action: "add-site", name: "Agence Test", kind: "agency" });
});

test("The queue is sorted by itself, and the sure contacts are validated in one go", async ({ page }) => {
  const state = await mockAdmin(page);
  // What a model read: sure when two readings gave the same function, to look at otherwise.
  // A fifth finding was never read: it waits apart, under « Pas encore relus ».
  state.queue.findings.push({ ...state.queue.findings[0], id: "f5", value: "06 39 98 00 55", methods: ["regex"], role_raw: "" });
  state.queue.findings.push({ id: "f3", club_key: "stade-d-armor", kind: "email", value: "contact@stade-armor.example.org", mobile: false, person_name: "", role_raw: "Contact du club", source_url: "https://stade-armor.example.org/contact", methods: ["regex", "ia", "accord"], score: 0.3 });
  state.queue.findings.push({ id: "f4", club_key: "stade-d-armor", kind: "phone", value: "02 99 00 00 00", mobile: false, person_name: "", role_raw: "", source_url: "https://stade-armor.example.org/contact", methods: ["regex", "ia"], score: 0.3 });
  page.on("dialog", (dialog) => void dialog.accept());
  await page.goto("/admin/");
  await page.getByRole("tab", { name: /À vérifier/ }).click();
  const sort = page.getByRole("group", { name: "Tri des contacts à vérifier" });
  await expect(sort.getByRole("button", { name: /^Sûrs/ })).toContainText("2");
  await expect(sort.getByRole("button", { name: /^À regarder/ })).toContainText("1");
  await expect(sort.getByRole("button", { name: /^Hors recherche/ })).toContainText("1");
  await expect(sort.getByRole("button", { name: /^Pas encore relus/ })).toContainText("1");
  await expect(sort.getByRole("button", { name: /^Tous/ })).toContainText("4");
  const club = page.getByRole("region", { name: "Stade d’Armor" });
  await expect(club.getByRole("listitem").filter({ hasText: "contact@stade-armor" })).toContainText("Fonction confirmée par deux lectures");
  // The unread one is not in the queue to check.
  await expect(club.getByRole("listitem").filter({ hasText: "06 39 98 00 55" })).toHaveCount(0);
  await expect(club.getByRole("listitem").filter({ hasText: "02 99 00 00 00" })).toContainText("À regarder");
  expect(await violations(page)).toEqual([]);

  // The filter keeps the sure ones only.
  await sort.getByRole("button", { name: /^Sûrs/ }).click();
  await expect(club.getByRole("listitem")).toHaveCount(2);
  await sort.getByRole("button", { name: "Valider les 2 sûrs affichés" }).click();
  await expect.poll(() => state.reviews.at(-1)).toEqual({ action: "approve-many", ids: ["f1", "f3"] });
  await sort.getByRole("button", { name: "Rejeter 1 hors sujet" }).click();
  await expect.poll(() => state.reviews.at(-1)).toEqual({ action: "reject-many", ids: ["f2"] });
  // One club, several sure contacts: its own button does the same for that club alone.
  await club.getByRole("button", { name: "Valider les 2 sûrs" }).click();
  await expect.poll(() => state.reviews.at(-1)).toEqual({ action: "approve-many", ids: ["f1", "f3"] });
});

test("The dashboard shows the figures of the business, by period", async ({ page }) => {
  await mockAdmin(page);
  await page.goto("/admin/");
  // The dashboard is the first thing an admin sees.
  await expect(page.getByRole("tab", { name: "Tableau de bord" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByText(/Stripe est encore en mode test/)).toBeVisible();
  const tile = (label: string) => page.locator(".adm-tile").filter({ has: page.locator("dt", { hasText: new RegExp(`^${label}$`) }) }).first();
  await expect(tile("Revenu mensuel récurrent")).toContainText("29,98 €");
  await expect(tile("Abonnés")).toContainText("1 Starter · 2 Medium · 0 Premium");
  await expect(tile("Comptes")).toContainText("58");
  await expect(tile("Revenus encaissés")).toContainText("14,99 €");
  await expect(tile("Moyenne de Moves dépensés")).toContainText("6,8");
  await expect(page.getByText("contacts à vérifier")).toBeVisible();
  // A shorter period leaves the payment of ten days ago out.
  await page.getByRole("group", { name: "Période" }).getByRole("button", { name: "7 jours" }).click();
  await expect(tile("Revenus encaissés")).toContainText("0 €");
  await page.getByRole("group", { name: "Période" }).getByRole("button", { name: "12 mois" }).click();
  await expect(page.getByRole("group", { name: "Regrouper par" }).getByRole("button", { name: "Mois" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".adm-chart")).toHaveCount(4);
  await expect(page.locator(".adm-top-list").first()).toContainText("Entraîneur U17");
  expect(await violations(page)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test("An admin offers Moves to a player and creates a promotion code", async ({ page }) => {
  const state = await mockAdmin(page);
  await page.goto("/admin/");
  await page.getByRole("tab", { name: "Joueurs" }).click();
  await expect(page.getByRole("row", { name: /lea@example.com/ })).toContainText("Medium");
  // A wide table scrolls in its frame: the page itself never does.
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await page.getByRole("group", { name: "Filtrer les joueurs" }).getByRole("button", { name: "Sans abonnement" }).click();
  await expect(page.getByRole("row", { name: /lea@example.com/ })).toHaveCount(0);
  await page.getByRole("row", { name: /tom@example.com/ }).getByRole("button", { name: "Offrir des Moves" }).click();
  const gift = page.getByRole("dialog");
  await gift.getByLabel("Nombre de Moves").fill("3");
  await gift.getByLabel(/Raison/).fill("Bienvenue");
  expect(await violations(page)).toEqual([]);
  await gift.getByRole("button", { name: "Offrir 3 Moves" }).click();
  await expect(page.getByText("3 Moves offerts à tom@example.com.")).toBeVisible();
  expect(state.pilot.gifts).toEqual([{ action: "gift", userId: "22222222-2222-4222-8222-222222222222", moves: 3, reason: "Bienvenue" }]);
  // The owner opens /admin to a confirmed account; an unconfirmed one must confirm first.
  await page.getByRole("group", { name: "Filtrer les joueurs" }).getByRole("button", { name: "Tous" }).click();
  await expect(page.getByRole("row", { name: /tom@example.com/ }).getByRole("button", { name: "Donner l’accès admin" })).toBeDisabled();
  await page.getByRole("row", { name: /lea@example.com/ }).getByRole("button", { name: "Donner l’accès admin" }).click();
  await expect(page.getByText("lea@example.com a maintenant accès à l’administration.")).toBeVisible();
  expect(state.pilot.gifts.at(-1)).toEqual({ action: "grant", userId: "11111111-1111-4111-8111-111111111111" });

  await page.getByRole("tab", { name: "Codes promo" }).click();
  await expect(page.getByRole("row", { name: /BIENVENUE/ })).toContainText("−20 % sur le premier paiement");
  await page.getByRole("button", { name: "Créer un code" }).click();
  const promo = page.getByRole("dialog");
  await promo.getByLabel(/^Code/).fill("rentree 30");
  await expect(promo.getByLabel(/^Code/)).toHaveValue("RENTREE30");
  await promo.getByLabel("Pourcentage", { exact: true }).fill("30");
  await expect(promo).toContainText("Medium 10,49 €");
  expect(await violations(page)).toEqual([]);
  await promo.getByRole("button", { name: "Créer le code" }).click();
  await expect(page.getByRole("row", { name: /RENTREE30/ })).toBeVisible();
  expect(state.pilot.promos[0]).toMatchObject({ action: "create", code: "RENTREE30", kind: "percent", value: 30, duration: "once" });
  await page.getByRole("row", { name: /BIENVENUE/ }).getByRole("button", { name: "Arrêter" }).click();
  await expect(page.getByRole("row", { name: /BIENVENUE/ })).toContainText("Arrêté");
});

test("An admin pilots the search engine without the server", async ({ page }) => {
  const state = await mockAdmin(page);
  await page.goto("/admin/");
  await page.getByRole("tab", { name: "Moteur" }).click();
  await expect(page.getByRole("heading", { name: "En marche" })).toBeVisible();
  await expect(page.locator(".adm-engine-state")).toContainText("Stade d’Armor");
  await expect(page.getByRole("region", { name: /Journal du moteur/ })).toContainText("Contacts trouvés");
  expect(await violations(page)).toEqual([]);
  await page.getByRole("button", { name: "Mettre en pause" }).click();
  await expect(page.getByRole("heading", { name: "En pause" })).toBeVisible();
  await page.getByRole("button", { name: "Relancer le moteur" }).click();
  await expect(page.getByRole("heading", { name: "En marche" })).toBeVisible();
  await page.getByRole("group", { name: "Rythme du moteur" }).getByRole("button", { name: "Lent", exact: true }).click();
  await expect(page.getByRole("list", { name: "Clubs relus par pays" })).toContainText("343 / 682");
  await expect(page.getByText("Dépensé aujourd’hui : 3.20 $ sur")).toBeVisible();
  await page.getByLabel("Budget de l’IA par jour, en dollars").fill("25");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await page.getByRole("button", { name: "Chercher de nouveaux clubs maintenant" }).click();
  await expect(page.getByRole("button", { name: "Recherche demandée…" })).toBeDisabled();
  await page.getByLabel("Chercher un site à visiter").fill("armor");
  await page.getByRole("button", { name: "Visiter maintenant" }).click();
  await expect(page.locator(".adm-engine-sites.is-waiting")).toContainText("Stade d’Armor");
  expect(state.pilot.engine).toEqual([
    { action: "pause" },
    { action: "resume" },
    { action: "pace", seconds: 45 },
    { action: "budget", dollars: 25 },
    { action: "discover" },
    { action: "visit", club: "stade-d-armor" },
  ]);
});

test("The traffic tab says how many came, from where, and how far they went", async ({ page }) => {
  await mockAdmin(page);
  await page.goto("/admin/");
  await page.getByRole("tab", { name: "Trafic" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Trafic" })).toBeVisible();
  // 30 visitors over the period, Google first with 14 visits of 30.
  await expect(page.locator(".adm-tile").filter({ has: page.getByText("Visiteurs", { exact: true }) })).toContainText("30");
  await expect(page.locator(".adm-tile").filter({ hasText: "Première source" })).toContainText("Google");
  const sources = page.locator(".adm-top-list").filter({ hasText: "D’où viennent les visiteurs" });
  await expect(sources.getByRole("listitem").first()).toContainText("Google");
  await expect(sources).toContainText("Instagram");
  await expect(page.locator(".adm-top-list").filter({ hasText: "Pages les plus vues" })).toContainText("Page de vente");
  await expect(page.locator(".adm-top-list").filter({ hasText: "Campagnes" })).toContainText("lancement");
  const funnel = page.getByRole("region", { name: "Du premier clic au paiement" }).or(page.locator(".adm-funnel"));
  await expect(funnel.getByRole("listitem").filter({ hasText: "Paiement confirmé" })).toContainText("5 %");
  // One week only: the three-day-old visits stay, the period changes the total.
  await page.getByRole("group", { name: "Période" }).getByRole("button", { name: "7 jours" }).click();
  await expect(page.locator(".adm-tile").filter({ has: page.getByText("Visiteurs", { exact: true }) })).toContainText("30");
  expect(await violations(page)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test("The table: yes or no on what waits, a correction on what is published, a file read before it is saved", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "mobile", "the table is a desk screen");
  await mockAdmin(page);
  const row = (id: string, more: Record<string, unknown>) => ({
    id, clubId: "stade-d-armor", club: "Stade d’Armor", country: "France", role: "Entraîneur U17", name: "Paul Durand", kind: "phone", value: "06 39 98 00 11",
    level: "Régional 1", sources: ["https://stade-armor.example.org/staff"], site: "https://stade-armor.example.org/", avis: "sure", why: "Deux lectures d’accord", online: false, ...more,
  });
  const pending = [
    row("p1", {}),
    row("p2", { role: "Trésorier", name: "", kind: "email", value: "tresorier@stade-armor.example.org", avis: "off", sources: ["https://stade-armor.example.org/bureau", "https://district.example.org/annuaire"] }),
    row("p3", { clubId: "fc-rive", club: "FC Rive", country: "Belgique", role: "Directeur sportif", name: "Lina Maes", value: "+32470123456", level: "", site: "" }),
  ];
  const published = [row("c1", { avis: "", why: "", online: true, sources: ["base de données"] }), row("c2", { avis: "", why: "", online: false, role: "Contact du club", name: "" })];
  const posts: Record<string, unknown>[] = [];
  await page.route(/\/api\/admin\/table\//, (route) => {
    const url = new URL(route.request().url());
    if (route.request().method() === "POST") {
      const body = route.request().postDataJSON() as { action: string; rows?: { id: string }[] };
      posts.push(body);
      if (body.action === "import")
        return route.fulfill({ json: { changes: [{ id: "c1", name: "Paul Durant" }], preview: [{ line: 2, club: "Stade d’Armor", what: ["Nom : Paul Durand → Paul Durant"] }], unknown: 1, untouched: 0, lines: 2 } });
      if (body.action === "decide") return route.fulfill({ json: { approved: 1, rejected: 1, refused: [{ id: "p3", message: "Contact : ce numéro est déjà publié sur une autre ligne." }] } });
      return route.fulfill({ json: { saved: body.rows?.length ?? 0, refused: [] } });
    }
    const view = url.searchParams.get("view") === "published" ? "published" : "pending";
    const avis = url.searchParams.get("avis");
    const all = view === "pending" ? pending : published;
    const rows = view === "pending" && avis && avis !== "all" ? all.filter((r) => r.avis === avis) : all;
    return route.fulfill({ json: { rows, total: rows.length, counts: { pending: 3, sure: 2, check: 0, off: 1, hold: 0, unread: 40, published: 2, online: 1 }, countries: ["Belgique", "France"] } });
  });
  await page.goto("/admin/");
  await page.getByRole("tab", { name: "Tableur" }).click();
  const table = page.getByRole("table");
  await expect(table.getByRole("row")).toHaveCount(3);
  await expect(table.getByRole("columnheader")).toHaveText(["Club", "Pays", "Fonction", "Nom", "Contact", "Niveau", "Source", "Avis", "Valider"]);

  // Everything read, then: a corrected function with a yes, a no, and a yes the server refuses.
  await page.getByLabel("Avis du tri").selectOption("all");
  await expect(table.getByRole("row")).toHaveCount(4);
  await expect(table.getByRole("link", { name: "district.example.org" })).toHaveAttribute("href", "https://district.example.org/annuaire");
  await expect(table.getByText("Hors sujet : ne sera pas publié")).toBeVisible();
  await page.getByLabel("Fonction, Stade d’Armor").first().fill("Entraîneur U18");
  await expect(page.locator(".adm-tb-save")).toContainText("1 ligne corrigée attend un Oui ou un Non");
  await page.getByRole("group", { name: /Valider, Stade d’Armor, Entraîneur U17/ }).getByRole("button", { name: "Oui" }).click();
  await page.getByRole("group", { name: /Valider, Stade d’Armor, Trésorier/ }).getByRole("button", { name: "Non" }).click();
  await page.getByRole("group", { name: /Valider, FC Rive/ }).getByRole("button", { name: "Oui" }).click();
  await expect(page.locator(".adm-tb-save")).toContainText("3 réponses : 2 oui, 1 non.");
  expect(await violations(page)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await page.screenshot({ path: testInfo.outputPath("tableau.png"), fullPage: true });
  await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await expect(page.getByText("ce numéro est déjà publié")).toBeVisible();
  expect(posts[0]).toEqual({ action: "decide", rows: [{ id: "p1", yes: true, role: "Entraîneur U18" }, { id: "p2", yes: false }, { id: "p3", yes: true }] });

  // Published: a name corrected in place, a hidden line put back online.
  page.once("dialog", (d) => void d.accept());
  await page.getByRole("button", { name: /Publiés/ }).click();
  await expect(table.getByRole("columnheader").last()).toHaveText("En ligne");
  await page.getByLabel("Nom, Stade d’Armor").first().fill("Paul Durant");
  await page.getByRole("group", { name: /En ligne, Stade d’Armor, Contact du club/ }).getByRole("button", { name: "Oui" }).click();
  await expect(page.locator(".adm-tb-save")).toContainText("2 lignes modifiées.");
  await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await expect.poll(() => posts.at(-1)).toEqual({ action: "save", rows: [{ id: "c1", name: "Paul Durant" }, { id: "c2", online: true }] });

  // A file: what it changes is shown first, and saved only on demand.
  await page.locator('input[type="file"]').setInputFiles({ name: "retour.csv", mimeType: "text/csv", buffer: Buffer.from("Référence;Nom\r\nc1;Paul Durant\r\nzz;x\r\n", "latin1") });
  const incoming = page.getByRole("region", { name: "Fichier à importer" });
  await expect(incoming).toContainText("Nom : Paul Durand → Paul Durant");
  await expect(incoming).toContainText("1 ignorée");
  expect((posts.at(-1) as { csv: string }).csv).toContain("Référence;Nom");
  await incoming.getByRole("button", { name: "Enregistrer 1 ligne" }).click();
  await expect.poll(() => posts.at(-1)).toEqual({ action: "save", rows: [{ id: "c1", name: "Paul Durant" }] });
});
