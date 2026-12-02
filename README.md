# NextMoov

Service français pour les joueurs de football amateur : un abonnement donne des « Moves », et 1 Move débloque le contact direct (téléphone ou e-mail) d'une personne d'un club, avec sa fonction.

Application Next.js 16 / React 19 / TypeScript, CSS écrit à la main, servie par Node derrière Caddy. Comptes et données dans Supabase, paiements Stripe. Un moteur de recherche de contacts (dossier `../scraper`) alimente le catalogue.

## Commandes

Node.js 20.9 ou plus récent.

```sh
npm ci
npm run dev            # développement, 127.0.0.1:3000
npm run build          # compilation de production
npm start              # 127.0.0.1:3310
npm run typecheck
npm test               # tests unitaires
npm run test:integration   # contre la base (voir « Tests »)
npm run test:e2e       # parcours navigateur (Playwright, Chromium)
```

## Organisation

- `src/app/` : pages et routes. `/` page de vente, `/decouvrir/` recherche gratuite d'un club, `/connexion/`, `/app/` espace membre (réservé aux abonnés), `/admin/` pilotage de l'équipe, pages légales, `/api/` routes serveur.
- `src/components/` : composants de l'espace membre, de la page de vente et de l'admin.
- `src/lib/` : règles métier partagées ; `src/lib/server/` : code réservé au serveur (accès base, Stripe, limiteur de débit, moteur).
- `supabase/migrations/` : schéma de la base, à appliquer dans l'ordre. `supabase/emails/` : modèles des e-mails d'authentification.
- `scripts/` : outils d'exploitation, détaillés plus bas.
- `deploy/` : fichiers systemd et Caddy du serveur, avec leur notice (`deploy/LISEZMOI.md`).
- `tests/` : tests unitaires, d'intégration et navigateur.
- `public/` : images, polices, `llms.txt`, manifeste.

## Configuration

Copier `.env.example` en `.env.local` et renseigner chaque variable. Les variables `NEXT_PUBLIC_` sont intégrées à la compilation : toute modification demande de reconstruire le site. Aucune clé secrète ne doit commencer par `NEXT_PUBLIC_`.

## Installer sur un nouveau serveur

1. Installer Node, Caddy et Chromium (utile au moteur et aux tests).
2. Récupérer le dépôt, copier `.env.local`, puis `npm ci && npm run build`.
3. Fichiers à reprendre en plus du dépôt, car git les ignore :
   - `web/.env.local` ;
   - `web/data/` (références de contacts et fichiers de travail) ;
   - `scraper/data/` (mémoire du moteur, bases importées, cibles).
   Les contacts, le catalogue, les comptes et les images publiées sont dans Supabase : rien à transférer.
4. Service du site (`/etc/systemd/system/nextmove.service`) : `next start --hostname 127.0.0.1 --port 3310`, `Restart=always`, `NODE_ENV=production`.
5. Caddy : un bloc pour le domaine qui fait `reverse_proxy 127.0.0.1:3310`, avec `request_body { max_size 4MB }` et les en-têtes `X-Content-Type-Options nosniff`, `X-Frame-Options DENY`, `Referrer-Policy strict-origin-when-cross-origin`. Rediriger `www` et le HTTP vers `https://domaine`. Tant que le site n'est pas ouvert aux moteurs de recherche, ajouter `X-Robots-Tag "noindex, nofollow, noarchive"`.
6. Services annexes : `nextmove-scraper` (moteur de recherche, ne démarre rien tant que « pause » est actif dans l'admin), `nextmove-purge.timer` (purge quotidienne), `nextmove-watch.timer` (alerte si le moteur ne répond plus).
7. Dans Supabase (Authentication → URL Configuration) : mettre la nouvelle adresse en « Site URL » et en URL de retour. Dans Stripe : relancer `scripts/stripe-setup.ts` avec la nouvelle adresse du webhook.
8. Construire puis redémarrer : ne redémarrer le service qu'après une compilation réussie, puis contrôler que `/`, `/app/` et `/admin/` répondent 200.

## Ouvrir le site aux moteurs de recherche

Trois endroits le ferment : `src/app/robots.ts`, la balise `noindex` et l'en-tête `X-Robots-Tag` de Caddy. Pour ouvrir : `SITE_INDEXABLE=1` dans `.env.local`, reconstruire, et retirer l'en-tête du fichier Caddy.

## Paiements

Stripe fonctionne en mode test tant que `STRIPE_SECRET_KEY` commence par `sk_test`. Le passage en réel se fait avec la clé `sk_live` puis `scripts/stripe-setup.ts` (produits, prix, webhook). Les remboursements et litiges retirent les Moves du compte (migration `20261130100000_clawback.sql`).

## Moteur de recherche de contacts

Dossier `../scraper` (Node, dépôt séparé sur la branche `moteur`). Il visite les sites de clubs, lit les coordonnées et les propose dans `/admin` ; tout se pilote depuis l'admin (pause, pays, budget quotidien). Son détail est dans `../scraper/README.md`.

## Valider et corriger les contacts

Dans `/admin`, deux écrans travaillent sur les mêmes données :

- « À vérifier » : les contacts trouvés par le moteur, club par club.
- « Tableur » : les mêmes contacts en lignes (club, pays, fonction, nom, contact, niveau, source). On répond Oui ou Non à ce qui attend, on corrige sur place ce qui est publié. « Exporter en CSV » sort la sélection ; « Importer un CSV » relit le fichier modifié, montre les changements, puis les enregistre sur demande. La colonne « Référence » relie chaque ligne du fichier à sa ligne du tableur : elle ne doit pas être modifiée. L'import ne crée pas de ligne.

Règles appliquées partout : seuls les mobiles et les e-mails sont publiés, une coordonnée n'est jamais publiée deux fois, une fonction sans lien avec le recrutement (trésorier, presse, partenariats) est refusée.

## Scripts

Tous se lancent depuis `web/`. Ceux qui écrivent font une simulation par défaut et n'écrivent qu'avec `--apply`.

```sh
node --conditions=react-server --env-file=.env.local --import tsx scripts/<script> [options]
```

| Script | Rôle |
|---|---|
| `import-base.mts <fichier.csv>` | importe une base de contacts déjà validée (format des ligues : club, équipes, fonction, téléphone, e-mail) |
| `import-mercato.mts <fichier.json>` | importe un classeur de prospection par pays (contact en texte libre) |
| `approve-sure.mts` | valide d'un coup les contacts que le tri classe « sûrs » |
| `quality-report.mts [fichier.csv]` | liste ce qu'il faut relire : clubs en double, noms coupés, régions, contacts en attente (lecture seule) |
| `tidy-data.mts` | unifie l'écriture des régions et masque les contacts des catégories de moins de 14 ans |
| `clean-findings.mts` | applique à la file d'attente les règles de lecture actuelles du moteur |
| `find-sites.mts` | cherche le site officiel des clubs qui n'en ont pas (Wikidata) |
| `logo-pass.mts` | récupère les logos sur les sites des clubs |
| `prune-countries.mts` | limite le moteur aux pays choisis |
| `export-contacts.mts <dossier> <pays…>` | un CSV par pays de ce que le moteur a trouvé |
| `purge.mts` | purge quotidienne promise par la politique de confidentialité (lancée par `nextmove-purge.timer`) |
| `engine-watch.mts` | alerte quand le moteur ne répond plus (lancé par `nextmove-watch.timer`) |
| `stripe-setup.ts` | crée ou met à jour produits, prix, portail et webhook Stripe |
| `import-clubs.ts`, `seed-scraper.ts`, `build-map.ts` | construction initiale du catalogue, de la liste du moteur et de la carte |

## Tests

- `npm test` : règles métier, sans base.
- `npm run test:integration` : exécute les routes et les règles contre la base Supabase configurée dans `.env.local`. Chaque test supprime ce qu'il crée. Une clé Stripe réelle est écartée d'office : les tests de paiement demandent une clé de test dans `.env.test.local`.
- `npm run test:e2e` : environ 300 parcours navigateur sur un catalogue de démonstration (`NEXT_PUBLIC_CATALOGUE=demo`), à 320, 390, 768, 1024 et 1440 pixels. Les tests mobiles sont des émulations Chromium, pas des essais sur appareil réel.
