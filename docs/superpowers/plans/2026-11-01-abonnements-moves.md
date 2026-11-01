# Abonnements, Moves et Stripe — plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Encaisser abonnements et packs en mode test Stripe, tenir un solde de Moves fiable côté serveur et fermer réellement le Vestiaire.

**Architecture:** Next.js sert des Route Handlers qui parlent à Stripe et à Supabase avec des clés serveur. Les Moves vivent dans un journal Postgres écrit uniquement par des fonctions SQL. Le webhook Stripe est la seule source de crédit.

**Tech Stack:** Next.js 16 (lire `node_modules/next/dist/docs/01-app/01-getting-started/15-route-handlers.md`), `stripe` 23, `@supabase/supabase-js` 2.99.3, Supabase CLI 2.107, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-01-abonnements-moves-design.md`

## Global Constraints

- Mode test uniquement : refuser de démarrer si `STRIPE_SECRET_KEY` ne commence pas par `sk_test_`.
- Offres : Starter 9,99 € / 12 Moves, Medium 14,99 € / 20, Premium 29,99 € / 45. Packs : 10, 25, 50 Moves à 1 € le Move. Devise EUR.
- Vestiaire : Medium et Premium. Statuts actifs : `active`, `trialing`, `past_due`.
- Aucune clé sans `NEXT_PUBLIC_` dans du code client : les modules serveur commencent par `import "server-only"`.
- Le navigateur n'envoie jamais de prix ni de quantité de Moves.
- Ne jamais afficher une clé dans un log ou une sortie de commande. Écrire `.env.local` sans l'imprimer.
- VPS partagé : ne jamais utiliser de `pkill` large ; viser le PID par le port. Toucher seulement à `/etc/caddy/sites/nextmove.caddy`.
- Style : Barlow Condensed + Manrope, anthracite, vert `#28F041`, pas de texte explicatif superflu, vérifié à 320, 390, 768, 1024 et 1440 px.

## Review Focus

- Retour de Stripe avant le webhook : le joueur voit un message d'attente, jamais un faux solde, et un message clair si rien n'arrive après 20 secondes.
- Session expirée au moment de payer ou de dépenser : renvoi vers `/connexion/`, sans erreur brute.
- Double clic sur Payer ou Débloquer : un seul paiement ouvert, un seul débit.
- Événements Stripe rejoués ou dans le désordre : état final juste, aucun crédit en double.
- Événement Stripe sans joueur identifiable : réponse 200, journal d'erreur, aucun crash et aucun crédit.

---

### Task 1: Tarifs et grille des offres

**Files:**
- Create: `src/lib/plans.ts`
- Modify: `src/lib/catalogue.ts`, `src/lib/demo.ts` (`initialState.credits: 20`)
- Test: `tests/domain.test.ts`, `tests/e2e/*.spec.ts` (montants attendus)

**Interfaces:**
- Produces: `plans: Record<PlanId, { name; priceCents; moves; lockerAccess; lookupKey }>`, `packs: Record<PackId, { moves; priceCents; lookupKey }>`, `type PlanId = "starter" | "medium" | "premium"`, `type PackId = "pack_10" | "pack_25" | "pack_50"`, `isActiveStatus(status: string): boolean`, `hasLockerAccess(plan: PlanId | null, status: string | null): boolean`.

- [ ] **Step 1: Write the failing tests**

```ts
assert.equal(plans.premium.moves, 45);
assert.equal(packs.pack_25.priceCents, 2500);
assert.equal(hasLockerAccess("starter", "active"), false);
assert.equal(hasLockerAccess("medium", "past_due"), true);
assert.equal(hasLockerAccess("premium", "canceled"), false);
// Catalogue : toutes les candidatures entre 2 et 5, tous les contacts payants entre 1 et 5.
```

- [ ] **Step 2: Run `npm test`.** Expected: FAIL, `plans` absent.
- [ ] **Step 3: Implement `plans.ts` and apply the spec's prices.** Contacts 30→5, 20→4, 25→4, 15→3, 10→2, 0→0 ; candidatures 25→4, 40→5, 15→2, 20→3.
- [ ] **Step 4: Update expected amounts in unit and browser tests**, sans changer ce qu'ils vérifient. Exemple : `opp-1` depuis 20 Moves laisse 16.
- [ ] **Step 5: Run `npm test`, `npm run build`, `npx playwright test`.** Expected: tout passe.
- [ ] **Step 6: Commit** `feat: grille des offres et nouveaux tarifs en Moves`.

### Task 2: Base de données des Moves

**Files:**
- Create: `supabase/migrations/20261101120000_moves.sql`, `tests/moves.integration.ts`
- Modify: `.env.local` (`SUPABASE_SERVICE_ROLE_KEY`), `.env.example`, `package.json` (`test:integration`)

**Interfaces:**
- Produces: tables de la spec ; RPC `spend_moves(p_user uuid, p_type text, p_id text, p_moves int, p_label text) returns text` renvoyant `ok`, `duplicate` ou `insufficient` ; `credit_moves(p_user, p_amount, p_kind, p_reference, p_label) returns boolean` ; `refund_purchase(p_user, p_type, p_id, p_reference) returns boolean` ; vue ou RPC `moves_balance(p_user) returns int`. Exécution réservée à `service_role`, sauf lecture du solde par son propriétaire.

- [ ] **Step 1: `supabase link --project-ref` du projet de `.env.local`,** et écrire la clé `service_role` via `supabase projects api-keys -o json`, sans l'afficher.
- [ ] **Step 2: Write the failing integration tests** avec deux comptes créés par `auth.admin.createUser` et supprimés en `finally` :

```ts
assert.equal(await credit(a, 10, "pack", "ref-1"), true);
assert.equal(await credit(a, 10, "pack", "ref-1"), false);
assert.equal(await balance(a), 10);
const results = await Promise.all([spend(a, "contact", "c1", 4), spend(a, "contact", "c1", 4)]);
assert.deepEqual(results.sort(), ["duplicate", "ok"]);
const race = await Promise.all([spend(a, "contact", "c2", 4), spend(a, "contact", "c3", 4)]);
assert.deepEqual(race.sort(), ["insufficient", "ok"]); // solde restant : 6, puis 2
assert.equal((await asUser(b).from("moves_ledger").select()).data?.length, 0);
assert.ok((await asUser(a).from("moves_ledger").insert({ amount: 999 })).error);
assert.ok((await asUser(a).rpc("credit_moves", { /* … */ })).error);
```

- [ ] **Step 3: Run `npm run test:integration`.** Expected: FAIL, tables absentes.
- [ ] **Step 4: Write the migration** (RLS, droits révoqués à `anon` et `authenticated`, `pg_advisory_xact_lock(hashtext(p_user::text))` dans `spend_moves`, journal sans `UPDATE` ni `DELETE`) puis `supabase db push`.
- [ ] **Step 5: Run the tests.** Expected: PASS, et aucun compte de test restant.
- [ ] **Step 6: Commit** `feat: journal des Moves et fonctions SQL`.

### Task 3: Configuration Stripe et bibliothèques serveur

**Files:**
- Create: `scripts/stripe-setup.ts`, `src/lib/server/stripe.ts`, `src/lib/server/admin.ts`, `src/lib/server/auth.ts`
- Modify: `package.json` (`stripe`, `server-only`), `.env.local`, `.env.example`

**Interfaces:**
- Produces: `getStripe(): Stripe` (lance une erreur hors `sk_test_`) ; `getAdmin(): SupabaseClient` ; `requireUser(request: Request): Promise<User | Response>` (401 JSON) ; `priceIdFor(lookupKey: string): Promise<string>`.

- [ ] **Step 1: Write `scripts/stripe-setup.ts`,** idempotent : produits et prix par `lookup_key`, portail (résiliation en fin de période, carte, factures, changement d'offre avec prorata à la hausse et à la fin de période à la baisse), webhook vers `https://nextmove.82-29-170-102.sslip.io/api/stripe/webhook` avec `checkout.session.completed`, `invoice.paid`, `customer.subscription.created`, `.updated`, `.deleted`. Le secret de signature est écrit dans `.env.local`, jamais imprimé.
- [ ] **Step 2: Run it twice.** Expected : le second passage ne crée rien ; lecture par l'API : 3 offres et 3 packs aux bons montants, un seul webhook.
- [ ] **Step 3: Implement the three server modules** et ajouter `NEXT_PUBLIC_SITE_URL`.
- [ ] **Step 4: Run `npm run typecheck`.** Expected: PASS. Vérifier qu'aucune clé secrète n'apparaît : `grep -r "sk_test\|whsec_" .next/static` ne renvoie rien.
- [ ] **Step 5: Commit** `feat: configuration Stripe et accès serveur`.

### Task 4: Webhook Stripe

**Files:**
- Create: `src/app/api/stripe/webhook/route.ts`, `src/lib/server/billing.ts`
- Test: `tests/webhook.integration.ts`

**Interfaces:**
- Consumes: Task 2 et 3.
- Produces: `handleStripeEvent(event: Stripe.Event): Promise<void>` ; `syncSubscription(subscriptionId: string): Promise<void>`. Le joueur s'identifie par `metadata.user_id` posé sur la session et l'abonnement (Task 5).

Attention, API Stripe récente : `current_period_end` est sur `subscription.items.data[0]`, et l'abonnement d'une facture sur `invoice.parent.subscription_details.subscription`. Vérifier sur les types de `stripe` 23.

- [ ] **Step 1: Write the failing tests,** événements signés avec `stripe.webhooks.generateTestHeaderString` et `syncSubscription` testé via de vrais objets de test Stripe :

```ts
// Signature invalide → 400
// Pack : session payée → +25, rejeu → toujours +25
// invoice.paid subscription_create (premium) → +45 ; subscription_cycle → +45 ; rejeu → rien
// invoice.paid subscription_update → aucun Move
// updated reçu avant created, deleted reçu puis created rejoué → état relu chez Stripe
// metadata absente → 200, aucun crédit
```

- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.** Corps brut avec `request.text()`. Références : identifiant de session pour un pack, identifiant de facture pour une offre. Erreur technique → 500, pour que Stripe réessaie.
- [ ] **Step 4: Run them.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: webhook Stripe et crédit des Moves`.

### Task 5: Paiement et portail

**Files:**
- Create: `src/app/api/checkout/route.ts`, `src/app/api/portal/route.ts`, `src/app/api/account/route.ts`
- Test: `tests/routes.integration.ts`

**Interfaces:**
- Produces: `POST /api/checkout { product }` → `{ url }` ou `{ portal: true }` ; `POST /api/portal` → `{ url }` ; `GET /api/account` → `{ balance, plan, status, currentPeriodEnd, cancelAtPeriodEnd, ledger, purchases }`.

- [ ] **Step 1: Write the failing tests:** 401 sans jeton ; produit inconnu → 400 ; joueur actif demandant une offre → `{ portal: true }` ; joueur actif demandant un pack → `{ url }` ; montant de la session égal à `plans` ; `metadata.user_id` présent sur session et abonnement ; même client Stripe réutilisé au second achat ; portail sans client → 404.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.** URL de retour : `${SITE}/?paiement=ok#dashboard` et `?paiement=annule`. Locale `fr`. Clé d'idempotence `${user.id}:${product}:` + tranche d'une minute pour le double clic.
- [ ] **Step 4: Run them.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: routes de paiement et de portail`.

### Task 6: Dépenses et Vestiaire côté serveur

**Files:**
- Create: `src/app/api/spend/route.ts`, `src/app/api/guides/[id]/route.ts`, `src/lib/server/guides.ts`
- Modify: `src/lib/demo.ts` (les `guides` ne gardent que `id`, `tag`, `title`, `duration`, `color`, `intro`)
- Test: `tests/routes.integration.ts`, `tests/domain.test.ts`

**Interfaces:**
- Produces: `POST /api/spend { type, id }` → `{ result: "ok" | "duplicate" | "insufficient" | "closed", balance }` ; `GET /api/guides/[id]` → `{ paragraphs }` ou 403.

- [ ] **Step 1: Write the failing tests:** prix lu au catalogue et non dans la requête ; offre close → `closed` sans débit ; contact gratuit → `ok` sans ligne négative ; Starter → 403 sur un guide ; Medium → 200 ; `past_due` → 200 ; résilié → 403 ; contenu des guides absent de `.next/static` après build (`grep -r "Commence par une présentation courte"` vide).
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run them.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: dépenses serveur et Vestiaire réservé`.

### Task 7: Interface

**Files:**
- Create: `src/components/plans-panel.tsx`, `src/components/wallet-panel.tsx`, `src/lib/account.ts`
- Modify: `src/components/next-move.tsx`, `src/components/auth-entry.tsx`, `src/components/account-access.tsx` (retirer « Les formules à venir »), `src/app/foundation.css`
- Test: `tests/e2e/billing.spec.ts`, `tests/e2e/fixtures.ts`

**Interfaces:**
- Consumes: routes des Tasks 5 et 6.
- Produces: hook `useAccount(): { user, account, refresh, loading }`.

- [ ] **Step 1: Write the failing browser tests** (réseau simulé avec `page.route`) :

```ts
// Offres : 4 cartes, 9,99 / 14,99 / 29,99 €, 12 / 20 / 45 Moves, offre actuelle signalée
// Visiteur qui choisit une offre → /connexion/
// Abonné → « Gérer mon abonnement » ouvre le portail ; date de fin affichée si résiliation prévue
// Connecté : solde réel, pas de « Ajouter 50 Moves de démonstration »
// Retour ?paiement=ok : message d'attente puis solde mis à jour ; message clair après 20 s
// 401 pendant un achat → /connexion/
// Double clic sur Débloquer → un seul POST /api/spend
// Vestiaire : Starter voit l'invitation, Medium lit le guide
// past_due : invitation à changer de carte
// Axe WCAG A/AA et aucun débordement sur les nouvelles fenêtres, 320 à 1440 px
```

- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.** Le visiteur non connecté garde l'état local. Connecté : solde, achats et candidatures viennent de `useAccount`.
- [ ] **Step 4: Run all tests and inspect captures** téléphone et ordinateur. Expected: PASS.
- [ ] **Step 5: Commit** `feat: offres, portefeuille et Vestiaire dans l'interface`.

### Task 8: Mise en ligne et essai réel

**Files:**
- Modify: `/etc/caddy/sites/nextmove.caddy`, `README.md`
- Test: `tests/e2e/stripe-live.spec.ts` (hors suite par défaut, sur l'adresse de préversion)

- [ ] **Step 1: Exclure `/api/*` du mot de passe Caddy,** valider avec `caddy validate`, recharger, et vérifier que les autres sites répondent.
- [ ] **Step 2: `npm run build`, redémarrer le serveur par PID** sur le port 3310.
- [ ] **Step 3: Parcours réel avec la carte `4242 4242 4242 4242`,** sur téléphone et ordinateur : inscription d'un compte de test, Premium → +45, pack 10 → +10, déblocage → débit, guide lu, résiliation au portail → droits jusqu'à la fin de période. Expected : journal et tableau de bord Stripe concordants ; compte de test supprimé.
- [ ] **Step 4: Carte `4000 0000 0000 0341` (échec de renouvellement) :** `past_due`, message visible, droits conservés.
- [ ] **Step 5: Vérifier dans Stripe** que le dernier échec de relance résilie l'abonnement ; sinon, signaler ce réglage de tableau de bord à Benjamin.
- [ ] **Step 6: Documenter dans le README** (révision 25) et **commit** `docs: paiements Stripe en mode test`.
