# Fichiers d'installation

Copies des fichiers du serveur actuel, à adapter aux chemins du nouveau.

| Fichier | Où le poser | Rôle |
|---|---|---|
| `nextmove.service` | `/etc/systemd/system/` | le site (`next start`, port 3310) |
| `nextmove-scraper.service` | `/etc/systemd/system/` | le moteur de recherche de contacts |
| `nextmove-purge.service` + `.timer` | `/etc/systemd/system/` | purge quotidienne (commandes non payées, comptes inactifs) |
| `nextmove-watch.service` + `.timer` | `/etc/systemd/system/` | alerte si le moteur ne répond plus |
| `nextmove.caddy` | `/etc/caddy/sites/` | domaine, redirections, en-têtes |

Après copie : `systemctl daemon-reload`, puis `systemctl enable --now nextmove nextmove-scraper nextmove-purge.timer nextmove-watch.timer` et `systemctl reload caddy`.

## À changer sur le nouveau serveur

Sur le serveur actuel tout tourne sous `root`. Pour le nouveau :

1. Créer un utilisateur sans privilèges (par exemple `nextmoov`), propriétaire du dossier du projet, et ajouter dans chaque unité `User=nextmoov`, `NoNewPrivileges=yes`, `ProtectSystem=strict`, `ProtectHome=read-only`, `PrivateTmp=yes`, avec `ReadWritePaths=` sur le dossier du projet.
2. Donner au moteur son propre fichier de variables (`SCRAPER_ENV=/chemin/scraper.env`) qui ne contient que `SCRAPER_TOKEN`, `SCRAPER_APP_URL`, `SCRAPER_AI=on` et la clé du modèle. Il lit aujourd'hui tout `web/.env.local`, donc aussi les clés Stripe et Supabase dont il n'a pas besoin.
3. Garder `.env.local` et `data/*.json` en mode 600.
4. `nextmove.caddy` contient l'en-tête `X-Robots-Tag "noindex…"` : le retirer le jour où le site s'ouvre aux moteurs de recherche (avec `SITE_INDEXABLE=1` et une reconstruction).
5. Prévoir de la place : le site et le moteur pèsent environ 2,5 Go avec leurs dépendances, une construction écrit 700 Mo.
