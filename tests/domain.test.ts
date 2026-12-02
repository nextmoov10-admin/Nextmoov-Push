import test from "node:test";
import assert from "node:assert/strict";
import {
  initialState,
  reducer as reduceAtCurrentTime,
  parseSaved,
  completion,
  defaultProfile,
} from "../src/lib/demo";
import { createCv } from "../src/lib/cv";
import { careerXp, careerLevel } from "../src/lib/career";
import {
  openOpportunities,
  opportunityTiming,
} from "../src/lib/opportunity-time";
import {
  plans,
  packs,
  hasLockerAccess,
  isActiveStatus,
  formatPrice,
} from "../src/lib/plans";
import { opportunities, contacts } from "../src/lib/catalogue";
const demoNow = Date.parse("2026-10-23T12:00:00Z");
const reducer: typeof reduceAtCurrentTime = (state, action, now = demoNow) =>
  reduceAtCurrentTime(state, action, now);

test("A repeated application debits the demo wallet exactly once", () => {
  const first = reducer(initialState, { type: "apply", id: "opp-1" });
  assert.equal(first.credits, 16);
  const repeated = reducer(first, { type: "apply", id: "opp-1" });
  assert.deepEqual(repeated, first);
  assert.equal(repeated.ledger.length, 1);
});
test("Insufficient credits and unknown offers cannot debit the wallet", () => {
  const state = { ...initialState, credits: 1 };
  assert.deepEqual(reducer(state, { type: "apply", id: "opp-1" }), state);
  assert.deepEqual(reducer(state, { type: "unlock", id: "contact-1" }), state);
  assert.deepEqual(reducer(state, { type: "apply", id: "unknown" }), state);
});
test("Purchased contact remains unlocked without another debit", () => {
  const first = reducer(initialState, { type: "unlock", id: "contact-1" });
  assert.equal(first.credits, 16);
  assert.deepEqual(first.unlocked, ["contact-1"]);
  assert.deepEqual(reducer(first, { type: "unlock", id: "contact-1" }), first);
});
test("Invalid or obsolete saved data does not crash the app", () => {
  assert.equal(parseSaved("{invalid"), null);
  assert.equal(
    parseSaved(JSON.stringify({ ...initialState, credits: -1 })),
    null,
  );
  assert.equal(
    parseSaved(JSON.stringify({ ...initialState, ledger: [{}] })),
    null,
  );
  assert.equal(
    parseSaved(
      JSON.stringify({ ...initialState, profile: { firstName: "Alex" } }),
    ),
    null,
  );
  assert.deepEqual(parseSaved(JSON.stringify(initialState)), initialState);
});
test("Completion reflects provided fields, including biography and video", () => {
  assert.equal(completion(defaultProfile), 80);
  assert.equal(
    completion({
      ...defaultProfile,
      bio: "Mon parcours",
      video: "https://youtu.be/example",
    }),
    100,
  );
});
test("CV generation produces a real PDF including Unicode-safe user input", async () => {
  const bytes = await createCv({
    ...defaultProfile,
    firstName: "Éloïse ⚽",
    lastName: "D’Angelo",
    bio: "Joueuse déterminée — prête à progresser.",
  });
  assert.equal(new TextDecoder().decode(bytes.slice(0, 5)), "%PDF-");
  assert.ok(bytes.length > 1500);
});

test("XP is automatic, unique per completed action, and unrelated actions grant nothing", () => {
  let s = reducer(initialState, { type: "favorite", id: "opp-1" });
  s = reducer(s, {
    type: "profile",
    profile: { ...s.profile, bio: "Mon parcours" },
  });
  assert.equal(careerXp(s.career), 0);
  s = reducer(s, { type: "apply", id: "opp-1" });
  assert.equal(careerXp(s.career), 100);
  assert.equal(s.credits, 16);
  assert.deepEqual(reducer(s, { type: "apply", id: "opp-1" }), s);
  s = reducer(s, { type: "unlock", id: "contact-1" });
  assert.equal(careerXp(s.career), 150);
  assert.equal(s.credits, 12);
  assert.deepEqual(reducer(s, { type: "unlock", id: "contact-1" }), s);
  s = reducer(s, { type: "read-guide", id: "message" });
  assert.equal(careerXp(s.career), 200);
  assert.equal(s.credits, 12);
  assert.deepEqual(reducer(s, { type: "read-guide", id: "message" }), s);
  s = reducer(s, { type: "read-guide", id: "cv" });
  assert.equal(careerXp(s.career), 250);
  s = reducer(s, { type: "contacted", id: "contact-1" });
  s = reducer(s, { type: "topup" });
  s = reducer(s, { type: "unlock", id: "contact-4" });
  assert.equal(careerXp(s.career), 250);
  s = reducer(s, { type: "unlock", id: "contact-3" });
  assert.equal(careerXp(s.career), 300);
  s = reducer(s, { type: "apply", id: "opp-3" });
  assert.equal(careerXp(s.career), 400);
  // JSON represents a free ledger entry's -0 as 0.
  assert.deepEqual(
    parseSaved(JSON.stringify(s)),
    JSON.parse(JSON.stringify(s)),
  );
});
test("Rejected actions never award XP and levels continue beyond the old mission cap", () => {
  for (const action of [
    { type: "unlock", id: "contact-1" },
    { type: "apply", id: "opp-1" },
    { type: "read-guide", id: "unknown" },
    { type: "unlock", id: "unknown" },
  ] as const) {
    const empty = { ...initialState, credits: 0 };
    assert.deepEqual(reducer(empty, action), empty);
  }
  assert.equal(
    careerXp(
      reducer(
        initialState,
        { type: "apply", id: "opp-1" },
        Date.parse("2027-03-15"),
      ).career,
    ),
    0,
  );
  assert.equal(careerLevel(600).number, 7);
  assert.equal(careerLevel(600).next, 700);
});
test("Glace unlocks at 200 automatic XP and reset clears progression", () => {
  assert.deepEqual(
    reducer(initialState, { type: "card-style", style: "ice" }),
    initialState,
  );
  let s = reducer(initialState, { type: "apply", id: "opp-1" });
  s = reducer(s, { type: "read-guide", id: "message" });
  assert.deepEqual(reducer(s, { type: "card-style", style: "ice" }), s);
  s = reducer(s, { type: "read-guide", id: "cv" });
  s = reducer(s, { type: "card-style", style: "ice" });
  assert.equal(s.career.cardStyle, "ice");
  assert.deepEqual(parseSaved(JSON.stringify(s)), s);
  assert.deepEqual(reducer(s, { type: "reset" }), initialState);
});
test("Legacy migration preserves acquired XP and purchases without double counting", () => {
  const purchased = reducer(initialState, { type: "unlock", id: "contact-1" });
  const { career, ...legacy } = purchased;
  assert.deepEqual(parseSaved(JSON.stringify(legacy)), purchased);
  const old = {
    ...purchased,
    career: {
      claimed: ["intro", "favorite", "cv"],
      cvExported: true,
      guidesRead: [],
      cardStyle: "ice",
    },
  };
  const migrated = parseSaved(JSON.stringify(old))!;
  assert.equal(migrated.career.xp, 225);
  assert.equal(migrated.career.cardStyle, "ice");
  assert.equal(migrated.credits, purchased.credits);
  assert.deepEqual(migrated.unlocked, purchased.unlocked);
  assert.deepEqual(parseSaved(JSON.stringify(migrated)), migrated);
  assert.deepEqual(
    reducer(migrated, { type: "unlock", id: "contact-1" }),
    migrated,
  );
  assert.equal(
    reducer(migrated, { type: "read-guide", id: "message" }).career.xp,
    275,
  );
  const completed = {
    ...old,
    career: { ...old.career, claimed: ["guide"], guidesRead: ["message"] },
  };
  const updated = parseSaved(JSON.stringify(completed))!;
  assert.equal(updated.career.xp, 100); // paid contact + guide, not another 75 XP
  assert.deepEqual(
    reducer(updated, { type: "read-guide", id: "message" }),
    updated,
  );
  assert.equal(
    parseSaved(
      JSON.stringify({
        ...old,
        career: { ...old.career, claimed: ["favorite", "favorite"] },
      }),
    ),
    null,
  );
  for (const xp of [-1, 1.5, "100", null]) {
    assert.equal(
      parseSaved(JSON.stringify({ ...purchased, career: { ...career, xp } })),
      null,
    );
  }
});

test("An expired opportunity never debits Moves, including the exact closing instant", () => {
  const deadline = Date.parse("2027-03-14T22:59:00.000Z");
  assert.equal(
    reducer(initialState, { type: "apply", id: "opp-1" }, deadline - 1).credits,
    16,
  );
  for (const now of [deadline, deadline + 1, deadline + 86_400_000]) {
    assert.deepEqual(
      reducer(initialState, { type: "apply", id: "opp-1" }, now),
      initialState,
    );
  }
});

test("Deadline labels use elapsed time and fail closed for invalid dates", () => {
  const closesAt = "2026-10-28T22:59:00.000Z";
  const end = Date.parse(closesAt);
  assert.match(
    opportunityTiming(closesAt, end - 2 * 86_400_000 - 3_600_000).label,
    /2 j 1 h/,
  );
  assert.equal(opportunityTiming(closesAt, end - 2 * 86_400_000).urgent, true);
  assert.equal(
    opportunityTiming(closesAt, end - 59_000).label,
    "Moins d’une minute restante",
  );
  assert.equal(opportunityTiming(closesAt, end).closed, true);
  assert.equal(opportunityTiming("invalid", demoNow).closed, true);
});

test("Portrait migration preserves existing wallets and removes unsafe image sources", () => {
  const saved = reducer(initialState, { type: "apply", id: "opp-1" });
  const legacy = JSON.parse(JSON.stringify(saved));
  delete legacy.profile.photo;
  const migrated = parseSaved(JSON.stringify(legacy));
  assert.equal(migrated?.profile.photo, "");
  assert.equal(migrated?.credits, 16);
  assert.deepEqual(migrated?.applications, ["opp-1"]);
  for (const photo of [
    "https://example.com/portrait.jpg",
    "data:image/svg+xml;base64,abcd",
    "data:image/jpeg;base64," + "a".repeat(400_000),
  ]) {
    assert.equal(
      parseSaved(
        JSON.stringify({ ...saved, profile: { ...saved.profile, photo } }),
      )?.profile.photo,
      "",
    );
  }
});

test("Freemium contact is retained once without changing a zero balance", () => {
  const empty = { ...initialState, credits: 0 };
  const next = reducer(empty, { type: "unlock", id: "contact-4" });
  assert.equal(next.credits, 0);
  assert.deepEqual(next.unlocked, ["contact-4"]);
  assert.deepEqual(reducer(next, { type: "unlock", id: "contact-4" }), next);
});
test("Only offers still open are proposed", () => {
  const closesAt = "2026-10-28T22:59:00.000Z";
  const end = Date.parse(closesAt);
  const offers = [{ closesAt }];
  assert.deepEqual(openOpportunities(offers, end - 1), offers);
  assert.deepEqual(openOpportunities(offers, end), []);
  assert.deepEqual(openOpportunities(offers, null), offers);
});

test("Plans, packs and locker access follow the offer grid", () => {
  assert.deepEqual(
    Object.entries(plans).map(([k, p]) => [k, p.priceCents, p.moves]),
    [
      ["starter", 999, 12],
      ["medium", 1499, 20],
      ["premium", 2999, 45],
    ],
  );
  assert.deepEqual(
    Object.entries(packs).map(([k, p]) => [k, p.moves, p.bonus, p.priceCents]),
    [
      ["pack_10", 10, 0, 1000],
      ["pack_25", 27, 2, 2500],
      ["pack_50", 55, 5, 5000],
    ],
  );
  // A subscription Move always stays cheaper than a top-up Move.
  const starterRate = plans.starter.priceCents / plans.starter.moves;
  for (const p of Object.values(packs)) {
    assert.ok(p.priceCents / p.moves > starterRate);
    assert.equal(p.moves - p.bonus, p.priceCents / 100);
  }
  assert.equal(isActiveStatus("past_due"), true);
  assert.equal(hasLockerAccess("starter", "active"), false);
  assert.equal(hasLockerAccess("medium", "past_due"), true);
  assert.equal(hasLockerAccess("premium", "canceled"), false);
  assert.equal(hasLockerAccess(null, null), false);
});
test("Catalogue costs are expressed in the new Moves scale", () => {
  for (const o of opportunities) assert.ok(o.cost >= 2 && o.cost <= 5);
  for (const c of contacts)
    if (c.tier !== "freemium") assert.ok(c.cost >= 1 && c.cost <= 5);
});

test("Prices are written the French way", () => {
  const nbsp = "\u00a0";
  assert.equal(formatPrice(0), `0${nbsp}€`);
  assert.equal(formatPrice(999), `9,99${nbsp}€`);
  assert.equal(formatPrice(1000), `10${nbsp}€`);
  assert.equal(formatPrice(2999), `29,99${nbsp}€`);
});

test("A server purchase grants local XP only, never local Moves", () => {
  const before = structuredClone(initialState);
  const paid = reducer(before, { type: "server-spend", item: "contact", cost: 3 });
  assert.equal(paid.credits, before.credits);
  assert.deepEqual(paid.unlocked, before.unlocked);
  assert.deepEqual(paid.ledger, before.ledger);
  assert.equal(paid.career.xp > before.career.xp, true);
  const free = reducer(before, { type: "server-spend", item: "contact", cost: 0 });
  assert.equal(free.career.xp, before.career.xp);
  const applied = reducer(before, {
    type: "server-spend",
    item: "application",
    cost: 4,
  });
  assert.equal(applied.career.xp > before.career.xp, true);
});

test("A contact owned on the server can be marked as contacted", () => {
  const id = contacts[0].id;
  const refused = reducer(initialState, { type: "contacted", id });
  assert.deepEqual(refused.contacted, []);
  const owned = reducer(initialState, { type: "contacted", id, owned: true });
  assert.deepEqual(owned.contacted, [id]);
});

test("club rarity, compatibility and team bands", async () => {
  const { clubs } = await import("../src/lib/catalogue");
  const { clubRarity, clubCompatibility, clubBands, playerCategory } =
    await import("../src/lib/network");
  const club = (id: string) => clubs.find((c) => c.id === id)!;
  // FC Horizon: one premium and two classic contacts.
  assert.deepEqual(clubRarity(club("fc-horizon")), { stars: 5, label: "Légendaire", tone: "legendary" });
  assert.equal(clubRarity(club("racing-lorrain")).stars, 4);
  assert.equal(playerCategory("15"), "U16");
  assert.equal(playerCategory("23"), "Seniors");
  assert.equal(playerCategory(""), null);
  // Category (40) and distance (40) are known here; the club's level is not, so they share the whole.
  // A U20 player is next to the Seniors, in the same region.
  assert.equal(clubCompatibility(club("fc-horizon"), { age: "19", region: "Île-de-France" }), 75);
  assert.equal(clubCompatibility(club("fc-horizon"), { age: "25", region: "Île-de-France" }), 100);
  assert.equal(clubCompatibility(club("fc-horizon"), { age: "12", region: "Bretagne" }), 22);
  // The same player from Toulouse: the category still fits half, the distance hardly.
  assert.equal(clubCompatibility(club("fc-horizon"), { age: "19", region: "Occitanie", city: "Toulouse" }), 30);
  // A level on each side joins the score: one step above the player is a full fit.
  assert.equal(
    clubCompatibility({ ...club("fc-horizon"), level: "Régional 1" }, { age: "25", region: "Île-de-France", level: "Régional 2" }),
    100,
  );
  assert.equal(
    clubCompatibility({ ...club("fc-horizon"), level: "National 2" }, { age: "25", region: "Île-de-France", level: "Départemental 2" }),
    83,
  );
  assert.equal(clubCompatibility(club("fc-horizon"), { age: "", region: "" }), null);
  const bands = clubBands(club("fc-horizon"));
  assert.deepEqual(bands.map((b) => [b.label, b.contacts.length]), [
    ["Tout le club", 1],
    ["Équipe Seniors", 3],
  ]);
  assert.deepEqual(bands[1].missing, ["Entraîneur adjoint", "Kiné"]);
});

test("every opportunity has a place on the map", async () => {
  const { opportunities } = await import("../src/lib/catalogue");
  const { cityPoint, project } = await import("../src/lib/geo");
  const map = (await import("../src/lib/map.generated.json")).default;
  const { exampleOpportunities } = await import("../src/lib/catalogue-examples");
  for (const o of [...opportunities, ...exampleOpportunities])
    assert.ok(cityPoint(o.city), `${o.city} is unknown`);
  // Examples never reach the test catalogue, and never reuse an id.
  assert.equal(opportunities.length, 4);
  assert.equal(new Set([...opportunities, ...exampleOpportunities].map((o) => o.id)).size, 14);
  assert.ok(exampleOpportunities.some((o) => o.country === "Espagne"));
  // Paris falls inside the box of Île-de-France.
  const [x, y] = project(2.35, 48.86);
  const idf = map.regions.find((r) => r.name === "Île-de-France")!;
  assert.ok(x > idf.box[0] && x < idf.box[2] && y > idf.box[1] && y < idf.box[3]);
  assert.equal(map.regions.length, 13);
  assert.equal(cityPoint("Ville inconnue"), null);
});

test("the review queue sorts itself: sure, to check, off topic, duplicates", async () => {
  const { findingBucket, duplicatesOf } = await import("../src/lib/finding-sort");
  const club = { site: "https://www.fc-essai.fr/" };
  const f = (over: Record<string, unknown>) => ({ kind: "phone" as const, value: "06 00 00 00 00", methods: ["regex"], score: 0.3, role_raw: "", ...over });
  assert.equal(findingBucket(f({ methods: ["tel_mailto"], score: 0.8 }), club).bucket, "sure");
  assert.equal(findingBucket(f({}), club).bucket, "check");
  assert.equal(findingBucket(f({ kind: "email", value: "contact@fc-essai.fr" }), club).bucket, "sure");
  // A hosted site is not the club's own domain.
  assert.equal(findingBucket(f({ kind: "email", value: "x@fc.footeo.com" }), { site: "https://fc.footeo.com/" }).bucket, "check");
  assert.equal(findingBucket(f({ role_raw: "Trésorier", methods: ["tel_mailto"], score: 0.9 }), club).bucket, "off");
  assert.equal(findingBucket(f({ role_raw: "Trésorier" }), { ...club, agency: true }).bucket, "check");
  assert.equal(findingBucket(f({ methods: ["pdf"], role_raw: "Entraîneur U17", score: 0.6 }), club).bucket, "sure");
  assert.equal(findingBucket(f({ methods: ["pdf"] }), club).bucket, "check");
  // The same number at two clubs is looked at; at three or more it belongs to none of them.
  assert.equal(findingBucket(f({ methods: ["tel_mailto"], score: 0.9 }), club, ["FC Autre"]).bucket, "check");
  assert.equal(findingBucket(f({ methods: ["tel_mailto"], score: 0.9 }), club, ["FC Autre", "US Tiers"]).bucket, "off");
  // An abandoned site: even a clickable number is only worth a look.
  assert.equal(findingBucket(f({ methods: ["tel_mailto"], score: 0.9 }), { ...club, note: "dernière actualité datée : 2017" }).bucket, "check");
  const twins = duplicatesOf(
    [
      { id: "a", club_key: "un", kind: "phone", value: "06 00 00 00 00" },
      { id: "b", club_key: "deux", kind: "phone", value: "0600000000" },
      { id: "c", club_key: "deux", kind: "email", value: "seul@exemple.fr" },
    ],
    (key) => `Club ${key}`,
  );
  assert.deepEqual([...twins.entries()], [["a", ["Club deux"]], ["b", ["Club un"]]]);
});

test("roles are named and ranked the way the founders asked", async () => {
  const { classifyRole, rolePriority } = await import("../src/lib/contact-rules");
  const label = (raw: string) => classifyRole(raw)?.role;
  assert.equal(label("Entraîneur adjoint Seniors"), "Entraîneur adjoint Seniors");
  assert.equal(label("Entraîneur des gardiens"), "Entraîneur des gardiens");
  assert.equal(label("Préparateur physique"), "Préparateur physique");
  assert.equal(label("Président"), "Président");
  assert.equal(label("Responsable technique U15"), "Responsable technique U15");
  assert.equal(label("Entraîneur U17"), "Entraîneur U17");
  const seniors = ["Préparateur physique", "Recrutement", "Entraîneur adjoint Seniors", "Président", "Directeur sportif", "Entraîneur Seniors", "Contact du club"];
  assert.deepEqual([...seniors].sort((a, b) => rolePriority(a) - rolePriority(b)), [
    "Entraîneur Seniors", "Directeur sportif", "Président", "Entraîneur adjoint Seniors", "Recrutement", "Préparateur physique", "Contact du club",
  ]);
  const youth = ["Détection U17", "Entraîneur adjoint U17", "Responsable technique U17", "Entraîneur U17"];
  assert.deepEqual([...youth].sort((a, b) => rolePriority(a) - rolePriority(b)), [
    "Entraîneur U17", "Responsable technique U17", "Entraîneur adjoint U17", "Détection U17",
  ]);
});

test("a function two readings agree on is sure, one reading alone is to check", async () => {
  const { findingBucket } = await import("../src/lib/finding-sort");
  const club = { site: "https://www.club.test/" };
  const base = { kind: "phone" as const, value: "+352621000000", score: 0.5 };
  assert.equal(findingBucket({ ...base, methods: ["regex", "ia", "accord"], role_raw: "Entraîneur U17" }, club).bucket, "sure");
  assert.equal(findingBucket({ ...base, methods: ["regex", "ia"], role_raw: "Entraîneur U17" }, club).bucket, "check");
  // An address at the club's own domain is no longer sure by itself once a model read it and found no function.
  assert.equal(findingBucket({ kind: "email", value: "x@club.test", score: 0.5, methods: ["tel_mailto", "ia"], role_raw: "" }, club).bucket, "check");
  assert.equal(findingBucket({ ...base, methods: ["regex", "ia", "accord"], role_raw: "hors sujet : Trésorier" }, club).bucket, "off");
});

test("only U14 to U19 and seniors are looked for; a function without a team always is", async () => {
  const { inTarget, classifyRole } = await import("../src/lib/contact-rules");
  for (const role of ["Entraîneur U14", "Entraîneur U19", "Entraîneur Seniors", "Entraîneur adjoint Seniors féminines", "Coordinateur U13-U15", "Responsable U14-15", "Trainer B-Jugend", "Entraîneur Cadets", "Hoofdtrainer JO17", "Président", "Directeur sportif", "Secrétariat du club", "Contact du club", "Responsable des jeunes", "Vice-président", ""])
    assert.equal(inTarget(role), true, role);
  for (const role of ["Entraîneur U13", "Entraîneur U6-7 (U6-7)", "Responsable catégorie U6 à U9", "Entraîneur Bambinis U7", "Contacts Pupilles", "Responsable école de foot", "Trainer F-Jugend", "Trainer JO11", "Coach Under 9s", "Éducateur Poussins", "Responsable école de foot U7 / Co-responsable catégorie U11"])
    assert.equal(inTarget(role), false, role);
  assert.equal(classifyRole("Vize-Präsident")?.role, "Vice-président");
  // The head of the youth commission is not shown as the president of the club.
  assert.equal(classifyRole("Président de la commission des jeunes")?.role, "Responsable des jeunes");
  assert.equal(classifyRole("Team manager Seniors")?.role, "Team manager");
  const { findingBucket } = await import("../src/lib/finding-sort");
  const f = { kind: "phone" as const, value: "06 39 98 00 11", score: 0.9, methods: ["tel_mailto", "ia", "accord"] };
  // A good contact outside today's search is kept aside, not thrown away.
  assert.equal(findingBucket({ ...f, role_raw: "Entraîneur U11" }, { site: "https://club.test/" }).bucket, "hold");
  assert.equal(findingBucket({ ...f, role_raw: "Entraîneur Seniors" }, { site: "https://club.test/", note: "niveau du club : local (Seniors : District 2)" }).bucket, "hold");
  assert.equal(findingBucket({ ...f, role_raw: "Entraîneur Seniors" }, { site: "https://club.test/", note: "niveau du club : regional (Seniors : Régional 2)" }).bucket, "sure");
  assert.equal(findingBucket({ ...f, role_raw: "Entraîneur U17" }, { site: "https://club.test/" }).bucket, "sure");
});

test("a team manager of an age group is that team's coach, not a club contact", async () => {
  const { classifyRole } = await import("../src/lib/contact-rules");
  assert.equal(classifyRole("Responsable d'équipe U18")?.role, "Entraîneur U18");
  assert.equal(classifyRole("Responsable d’équipe u18 · National")?.role, "Entraîneur U18");
  assert.equal(classifyRole("U15 - EDUCATEUR D'EQUIPE")?.role, "Entraîneur U15");
  assert.equal(classifyRole("SENIORS - EDUCATEUR D'EQUIPE")?.role, "Entraîneur Seniors");
  assert.equal(classifyRole("Chef d'équipe Seniors")?.role, "Entraîneur Seniors");
  assert.equal(classifyRole("Teamverantwoordelijke U15")?.role, "Entraîneur U15");
  assert.equal(classifyRole("Responsable équipement")?.role, "Contact du club");
});

import { answerOf, parseCsv, phoneCell, readSheet, samePhone, toCsv } from "../src/lib/sheet-csv";

test("The table goes out as a file a spreadsheet opens and comes back the same", () => {
  const header = ["Référence", "Club", "Fonction", "Contact"];
  const file = toCsv(header, [["a1", 'FC "Les Bleus"; Nord', "=cmd|x", "+32470123456"], ["a2", "AS Deux\nLignes", "Entraîneur U17", "06 12 34 56 78"]], 3);
  assert.ok(file.startsWith("\ufeff"), "Excel reads the accents");
  const cells = parseCsv(file);
  assert.deepEqual(cells[0], header);
  // A formula is defused, a foreign number keeps its plus as text, a French one its zero.
  assert.deepEqual(cells[1], ["a1", 'FC "Les Bleus"; Nord', "'=cmd|x", "+32 470123456"]);
  assert.deepEqual(cells[2], ["a2", "AS Deux\nLignes", "Entraîneur U17", "06 12 34 56 78"]);
  assert.equal(phoneCell("06 12 34 56 78"), "06 12 34 56 78");
  const back = readSheet(file);
  assert.deepEqual(back.lines[0], { line: 2, id: "a1", club: 'FC "Les Bleus"; Nord', role: "=cmd|x", value: "+32 470123456" });
});

test("An edited file is read whatever the spreadsheet did to it", () => {
  // Commas, no quotes, a column moved, another one added, an empty line.
  const read = readSheet("Nom,REFERENCE,Remarque,Valider\nCamille,a1,vu,Oui\n\nLéo,a2,,\n");
  assert.deepEqual(read.lines, [{ line: 2, name: "Camille", id: "a1", answer: "Oui" }, { line: 3, name: "Léo", id: "a2", answer: "" }]);
  assert.equal(readSheet("a\tb\n1\t2").lines.length, 0);
  assert.match(readSheet("Club;Nom\nx;y").error ?? "", /Référence/);
  assert.match(readSheet("Référence").error ?? "", /vide/);
  assert.deepEqual(["oui", "OUI ", "x", "1", "non", "N", "0", "", "peut-être"].map(answerOf), [true, true, true, true, false, false, false, null, null]);
  assert.ok(samePhone("06 12 34 56 78", "612345678") && samePhone("+33612345678", "06 12 34 56 78") && samePhone("32470123456", "+32 470123456"));
  assert.ok(!samePhone("06 12 34 56 78", "06 12 34 56 79") && !samePhone("", ""));
});
