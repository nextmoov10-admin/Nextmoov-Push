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
