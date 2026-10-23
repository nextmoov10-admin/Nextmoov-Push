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
import {
  careerXp,
  careerLevel,
  maxCareerXp,
  missionReady,
} from "../src/lib/career";
import { opportunityTiming } from "../src/lib/opportunity-time";
const demoNow = Date.parse("2026-10-23T12:00:00Z");
const reducer: typeof reduceAtCurrentTime = (state, action, now = demoNow) =>
  reduceAtCurrentTime(state, action, now);

test("A repeated application debits the demo wallet exactly once", () => {
  const first = reducer(initialState, { type: "apply", id: "opp-1" });
  assert.equal(first.credits, 55);
  const repeated = reducer(first, { type: "apply", id: "opp-1" });
  assert.deepEqual(repeated, first);
  assert.equal(repeated.ledger.length, 1);
});
test("Insufficient credits and unknown offers cannot debit the wallet", () => {
  const state = { ...initialState, credits: 10 };
  assert.deepEqual(reducer(state, { type: "apply", id: "opp-1" }), state);
  assert.deepEqual(reducer(state, { type: "unlock", id: "contact-1" }), state);
  assert.deepEqual(reducer(state, { type: "apply", id: "unknown" }), state);
});
test("Purchased contact remains unlocked without another debit", () => {
  const first = reducer(initialState, { type: "unlock", id: "contact-1" });
  assert.equal(first.credits, 60);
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

test("Career XP requires completed missions, cannot be claimed twice, and never changes credits", () => {
  assert.deepEqual(
    reducer(initialState, { type: "claim-mission", id: "intro" }),
    initialState,
  );
  const ready = reducer(initialState, { type: "favorite", id: "opp-1" });
  const claimed = reducer(ready, { type: "claim-mission", id: "favorite" });
  assert.deepEqual(claimed.career.claimed, ["favorite"]);
  assert.equal(claimed.credits, 80);
  assert.deepEqual(
    reducer(claimed, { type: "claim-mission", id: "favorite" }),
    claimed,
  );
  const paid = reducer(initialState, { type: "apply", id: "opp-1" });
  assert.deepEqual(paid.career, initialState.career);
});
test("Glace card style unlocks only at 200 preparation XP", () => {
  assert.deepEqual(
    reducer(initialState, { type: "card-style", style: "ice" }),
    initialState,
  );
  let s = reducer(initialState, { type: "favorite", id: "opp-1" });
  s = reducer(s, { type: "claim-mission", id: "favorite" });
  s = reducer(s, { type: "read-guide", id: "message" });
  s = reducer(s, { type: "claim-mission", id: "guide" });
  s = reducer(s, { type: "cv-exported" });
  s = reducer(s, { type: "claim-mission", id: "cv" });
  s = reducer(s, { type: "card-style", style: "ice" });
  assert.equal(s.career.cardStyle, "ice");
  assert.deepEqual(parseSaved(JSON.stringify(s)), s);
  assert.deepEqual(reducer(s, { type: "reset" }), initialState);
});
test("Existing prototype saves migrate without losing profiles or purchases", () => {
  const saved = reducer(initialState, { type: "unlock", id: "contact-1" });
  const { career, ...legacy } = saved;
  assert.deepEqual(parseSaved(JSON.stringify(legacy)), saved);
  assert.equal(
    parseSaved(
      JSON.stringify({
        ...saved,
        career: { ...career, claimed: ["favorite", "favorite"] },
      }),
    ),
    null,
  );
});

test("An expired opportunity never debits Moves, including the exact closing instant", () => {
  const deadline = Date.parse("2026-10-28T22:59:00.000Z");
  assert.equal(
    reducer(initialState, { type: "apply", id: "opp-1" }, deadline - 1).credits,
    55,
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

test("Action missions require a submitted application or an acquired, contacted person", () => {
  assert.equal(missionReady(initialState, "application"), false);
  assert.equal(missionReady(initialState, "outreach"), false);
  assert.deepEqual(
    reducer(initialState, { type: "contacted", id: "contact-1" }),
    initialState,
  );
  assert.deepEqual(
    reducer(initialState, { type: "claim-mission", id: "outreach" }),
    initialState,
  );
  let s = reducer(initialState, { type: "apply", id: "opp-1" });
  assert.equal(careerXp(s.career), 0);
  s = reducer(s, { type: "claim-mission", id: "application" });
  assert.equal(careerXp(s.career), 100);
  assert.equal(careerLevel(careerXp(s.career)).number, 2);
  assert.deepEqual(reducer(s, { type: "claim-mission", id: "application" }), s);
  s = reducer(s, { type: "unlock", id: "contact-1" });
  assert.equal(missionReady(s, "outreach"), false);
  s = reducer(s, { type: "contacted", id: "contact-1" });
  const beforeClaim = s.credits;
  s = reducer(s, { type: "claim-mission", id: "outreach" });
  assert.equal(s.credits, beforeClaim);
  assert.equal(careerXp(s.career), 250);
  assert.deepEqual(reducer(s, { type: "claim-mission", id: "outreach" }), s);
  assert.deepEqual(parseSaved(JSON.stringify(s)), s);
  assert.equal(careerXp(reducer(s, { type: "topup" }).career), 250);
  assert.equal(careerLevel(maxCareerXp).number, 6);
  assert.equal(careerLevel(maxCareerXp).next, maxCareerXp);
});

test("Portrait migration preserves existing wallets and removes unsafe image sources", () => {
  const saved = reducer(initialState, { type: "apply", id: "opp-1" });
  const legacy = JSON.parse(JSON.stringify(saved));
  delete legacy.profile.photo;
  const migrated = parseSaved(JSON.stringify(legacy));
  assert.equal(migrated?.profile.photo, "");
  assert.equal(migrated?.credits, 55);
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
