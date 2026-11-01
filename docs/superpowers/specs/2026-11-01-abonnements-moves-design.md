# Abonnements, Moves et paiements Stripe

## Intention

NEXT MOVE doit encaisser de vrais paiements. Un joueur connecté s'abonne ou recharge des Moves, voit un solde fiable, peut résilier seul et dépense ses Moves sur des contacts et des candidatures. Les griefs relevés chez les concurrents guident les priorités : débits après résiliation, compte bloqué après paiement, prix flous.

## Décisions du porteur

| Offre | Prix par mois | Moves par mois | Vestiaire |
|---|---|---|---|
| Gratuit | 0 € | 0, recharge possible | Non |
| Starter | 9,99 € | 12 | Non |
| Medium | 14,99 € | 20 | Oui |
| Premium | 29,99 € | 45 | Oui |

- Recharges sans abonnement : 1 Move = 1 €, packs de 10, 25 et 50 Moves.
- Dépenses : 1 à 5 Moves pour un contact selon sa rareté, 2 à 5 pour une candidature. Les contacts Freemium restent gratuits (révision 8).
- Candidature non retenue : Moves conservés par NEXT MOVE. Opportunité annulée par l'organisateur : Moves recrédités.
- Stripe en mode test d'abord. Pas d'IA. Pas de parcours mineur : le compte est tenu par un majeur.

## Objectifs

- Acheter un abonnement ou un pack depuis l'app, sur téléphone comme sur ordinateur.
- Créditer une seule fois chaque paiement, même si Stripe renvoie l'événement.
- Résilier en libre-service, avec prochain prélèvement et date de fin visibles.
- Empêcher un double débit et un solde négatif, y compris avec deux clics simultanés.
- Fermer réellement le Vestiaire : le texte des guides ne quitte pas le serveur sans droit.

## Hors périmètre

Vrai catalogue de contacts et d'opportunités, administration, e-mails transactionnels, affiliation, profils en base, facturation annuelle, codes promo, passage en mode live.

## Ce qu'il ne faut surtout pas obtenir

Un solde modifiable depuis le navigateur. Une clé secrète dans le JavaScript client. Un crédit accordé au retour de la page de paiement plutôt qu'à la confirmation de Stripe. Un abonné prélevé après résiliation.

## Fonctionnement

### Données (Supabase, migrations dans `supabase/migrations/`)

- `moves_ledger` : journal immuable. `user_id`, `amount` (positif ou négatif), `kind` (`plan_allowance`, `pack`, `contact`, `application`, `refund`), `reference` unique, `label`, `created_at`. Le solde est la somme du journal.
- `subscriptions` : une ligne par joueur. `user_id`, `stripe_customer_id`, `stripe_subscription_id`, `plan`, `status`, `current_period_end`, `cancel_at_period_end`.
- `stripe_customers` : lien `user_id` et `stripe_customer_id`, pour réutiliser le client lors d'un achat de pack.
- `purchases` : `user_id`, `item_type`, `item_id`, `moves`, avec unicité `(user_id, item_type, item_id)`. Dit ce que le joueur possède.
- RLS active partout : chaque joueur lit ses lignes, personne n'écrit depuis le navigateur.
- Fonctions SQL appelées avec la clé `service_role` uniquement :
  - `spend_moves(user, item_type, item_id, moves, label)` verrouille le joueur (`pg_advisory_xact_lock`), refuse un doublon ou un solde insuffisant, et écrit journal et achat dans la même transaction.
  - `credit_moves(user, amount, kind, reference, label)` ignore une référence déjà vue.
  - `refund_purchase(user, item_type, item_id, reference)` pour l'annulation d'une opportunité. Appel manuel jusqu'à l'administration.

### Serveur (Route Handlers Next.js)

L'export statique est déjà abandonné. Toute route vérifie le jeton Supabase du joueur (en-tête `Authorization: Bearer`). Tarifs et quantités vivent côté serveur (`src/lib/plans.ts`) ; le navigateur n'envoie jamais un prix ni un nombre de Moves.

- `POST /api/checkout` : `{ product: "starter" | "medium" | "premium" | "pack_10" | "pack_25" | "pack_50" }` renvoie l'adresse Stripe Checkout. Refuse un second abonnement actif et renvoie vers le portail.
- `POST /api/portal` : renvoie l'adresse du portail client Stripe (résiliation, carte, factures).
- `POST /api/spend` : `{ type: "contact" | "application", id }`. Prix lu dans le catalogue serveur, clôture vérifiée pour une candidature.
- `GET /api/guides/[id]` : contenu d'un guide, 403 sans offre Medium ou Premium active.
- `POST /api/stripe/webhook` : vérifie la signature sur le corps brut.
  - `checkout.session.completed` en mode paiement : crédite le pack, référence = identifiant de session.
  - `invoice.paid` : crédite l'offre pour `subscription_create` et `subscription_cycle`, référence = identifiant de facture.
  - `customer.subscription.created/updated/deleted` : synchronise `subscriptions`, en relisant l'abonnement chez Stripe pour ne pas dépendre de l'ordre des événements.
  - Une erreur renvoie 500 pour que Stripe réessaie.

### Stripe

Un script idempotent (`scripts/stripe-setup.ts`) crée produits, prix identifiés par `lookup_key`, configuration du portail et webhook. Le compte Stripe et le webhook visent `https://nextmove.82-29-170-102.sslip.io` jusqu'au domaine.

Le portail gère résiliation en fin de période, reprise d'un abonnement en cours de résiliation, changement de carte, factures et changement d'offre :

- **Montée en gamme** : immédiate, Stripe facture la différence au prorata. Le Vestiaire suit tout de suite ; les Moves de la nouvelle offre arrivent au renouvellement suivant, seules les factures `subscription_create` et `subscription_cycle` créditent. Cela évite d'obtenir une grosse dotation pour quelques centimes en fin de période. Un joueur pressé peut acheter un pack.
- **Baisse de gamme** : à la fin de la période, sans remboursement ni nouveau prélèvement immédiat.

Un abonnement est « actif » pour les droits et pour bloquer un second achat quand son statut est `active`, `trialing` ou `past_due`, y compris en cours de résiliation. Tout joueur actif est renvoyé vers le portail. Échec de paiement : les droits restent pendant les relances de Stripe, un message invite à changer de carte, et après la dernière relance l'abonnement est résilié (réglage à vérifier dans le tableau de bord Stripe).

### Interface

Mêmes composants et direction artistique ; aucun texte explicatif superflu.

- **Fenêtre Offres** (bouton Membership, menu du compte) : quatre offres, offre actuelle indiquée, bouton de paiement ou de gestion.
- **Fenêtre Mes Moves** : pour un joueur connecté, solde réel, packs, historique du journal. La recharge simulée disparaît pour lui.
- **Retour de paiement** : message d'attente tant que le webhook n'a pas confirmé, en relisant le solde pendant quelques secondes.
- **Dépense** : écran de confirmation avec coût, solde et ce que l'achat donne. Pour un joueur connecté, candidatures et contacts passent par `/api/spend` et se relisent depuis `purchases`.
- **Vestiaire** : titres visibles par tous, lecture réservée à Medium et Premium, invitation vers les offres sinon.
- **Visiteur non connecté** : la démonstration locale reste telle quelle, sans lecture des guides ; acheter renvoie vers `/connexion/`.

Le catalogue fictif reste celui du prototype, avec les nouveaux tarifs : contacts à 20 et 30 Moves ramenés à 4 et 5, 25 à 4, 15 à 3, 10 à 2, gratuits inchangés ; candidatures 25 → 4, 40 → 5, 15 → 2, 20 → 3. Le solde de démonstration passe de 80 à 20 Moves.

### Infrastructure

- `.env.local` reçoit `SUPABASE_SERVICE_ROLE_KEY`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `NEXT_PUBLIC_SITE_URL`. Aucune sans `NEXT_PUBLIC_` n'est lue par du code client.
- Caddy : le mot de passe de préversion ne s'applique plus à `/api/*`. Sinon il bloquerait les webhooks Stripe et entrerait en conflit avec l'en-tête `Authorization`. Ces routes ont leur propre authentification.

## Choix de construction (non demandés explicitement, à contester)

- Les Moves n'expirent pas, qu'ils viennent d'un pack ou d'un abonnement. La clause d'expiration du document juridique n'a jamais été confirmée, et l'avocat pourra la revoir.
- Une résiliation garde les droits et les Moves acquis jusqu'à la fin de la période payée ; les Moves restent ensuite utilisables.
- Les règles de changement d'offre et d'échec de paiement décrites dans la section Stripe.
- Les comptes et abonnements de test sont créés dans le projet Supabase actuel, puis supprimés par les tests. Le lancement n'ayant pas eu lieu, un second projet ne se justifie pas.
- Un remboursement Stripe manuel ne retire pas automatiquement les Moves ; l'équipe ajuste le journal.
- XP et styles de carte restent locaux jusqu'à l'étape des profils.

## Vérification

- Tests SQL ou d'intégration contre Supabase : double crédit, double dépense simultanée, solde insuffisant, RLS (un joueur ne lit pas les lignes d'un autre et n'écrit rien).
- Tests du webhook avec événements signés, y compris rejeu et ordre inversé.
- Parcours navigateur ordinateur et téléphone avec une carte de test Stripe : abonnement, recharge, dépense, résiliation, Vestiaire ouvert puis fermé.
- Les 77 tests existants restent verts après adaptation des tarifs.

## Bloquant avant le passage en mode live

Laissé à l'avocat et hors de cette étape, mais à régler avant tout vrai paiement : CGV/CGU, renonciation au droit de rétractation pour un contenu livré immédiatement, déclaration de majorité ou accord parental à l'achat, mentions sur le catalogue réel.
