import test from "node:test";
import assert from "node:assert/strict";
import {
  initialState,
  reducer,
  parseSaved,
  completion,
  defaultProfile,
} from "../src/lib/demo";
import { createCv } from "../src/lib/cv";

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
