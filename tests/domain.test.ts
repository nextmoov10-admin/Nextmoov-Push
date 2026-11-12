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
