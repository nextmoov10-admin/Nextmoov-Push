// Run: node --conditions=react-server --import tsx tests/traffic.integration.ts
// No network: only how a visit is named.
import test from "node:test";
import assert from "node:assert/strict";
import { sourceOf, stepOf } from "../src/lib/server/traffic";

const hit = (referrer: string, query = "") => ({ path: "/", query, referrer, host: "nextmoov.fr" });

test("a visit is named after where it comes from", () => {
  assert.equal(sourceOf(hit("")), "Accès direct");
  assert.equal(sourceOf(hit("https://www.google.fr/search?q=x")), "Google");
  assert.equal(sourceOf(hit("https://l.instagram.com/?u=x")), "Instagram");
  assert.equal(sourceOf(hit("https://www.tiktok.com/@x")), "TikTok");
  assert.equal(sourceOf(hit("https://duckduckgo.com/")), "Autres moteurs de recherche");
  assert.equal(sourceOf(hit("https://un-blog.exemple.fr/article")), "un-blog.exemple.fr");
  // Moving inside the site is not a new visit.
  assert.equal(sourceOf(hit("https://nextmoov.fr/decouvrir/")), null);
  // The tag of a shared link wins over everything else.
  assert.equal(sourceOf(hit("", "?utm_source=ig&utm_campaign=lancement")), "Instagram");
  assert.equal(sourceOf(hit("https://www.google.fr/", "?utm_source=Partenaire_Club")), "Partenaire_club");
});

test("pages stand for the steps of the way in", () => {
  assert.equal(stepOf("/", ""), "vente");
  assert.equal(stepOf("/decouvrir/", "?club=x"), "parcours");
  assert.equal(stepOf("/decouvrir/", "?club=x&etape=acces"), "acces");
  assert.equal(stepOf("/connexion/", ""), "compte");
  assert.equal(stepOf("/bienvenue/", ""), "paye");
  assert.equal(stepOf("/conditions/", ""), null);
});
