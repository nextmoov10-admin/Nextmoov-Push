# NEXT MOVE — premier prototype

Application Next.js / React / TypeScript, en français, servie par Node sur le VPS. Le catalogue et le profil joueur sont fictifs. L’authentification Supabase est réelle sur `/connexion/`, comme les paiements Stripe en mode test (révision 25) ; aucun paiement réel ni envoi à un club n’est activé.

## Démarrage

Node.js 20.9+ est nécessaire. Le projet a été compilé avec Node 20.20.2. Pour la production future, utiliser une version LTS encore maintenue et compatible au moment du déploiement.

```sh
npm ci
npm run dev
```

Pour inspecter la version compilée :

```sh
npm run build
npm run preview
```

L'aperçu local écoute uniquement sur `127.0.0.1:3100`. Supabase Auth fonctionne côté navigateur. Les achats, droits et soldes d’un joueur connecté passent par les routes serveur et le journal en base (révision 25).

## Parcours disponibles

- Tableau de bord, création et édition d'un profil en trois étapes.
- Opportunités fictives : filtres, détails, favoris ; candidature simulée pour un visiteur, débitée en Moves pour un joueur connecté.
- Contacts fictifs : filtres, déblocage et suivi des démarches, avec le même partage.
- Joueur connecté : offres, packs, solde réel, historique et résiliation, en mode test Stripe (révision 25). Vestiaire réservé à Medium et Premium.
- Visiteur : portefeuille de démonstration avec historique et protection contre les doubles dépenses pour une même action.
- CV PDF généré côté navigateur depuis le profil.
- Conseils de préparation, recherche, notifications locales et réinitialisation.
- Conservation des changements dans `localStorage`, avec validation du format lors de la restauration.

Les règles du portefeuille de démonstration servent uniquement à valider l'expérience du visiteur. Pour un joueur connecté, soldes, achats et droits d'accès sont vérifiés et enregistrés côté serveur. XP et styles de carte restent locaux.

## Organisation

- `src/components/next-move.tsx` : navigation et composition des vues.
- `src/components/` : carte joueur, carte opportunité, assistant de profil et composants communs.
- `src/lib/demo.ts` : données fictives et transitions d'état du prototype.
- `src/lib/cv.ts` : génération du PDF.
- `src/app/globals.css` : système visuel et adaptations responsive.
- `tests/` : tests des transitions, du PDF et des parcours navigateur.
- `.openai/hosting.json` : identité de l'aperçu privé Sites ; elle ne configure pas le VPS de production.

## Vérifications

```sh
npm run typecheck
npm test
npm run test:e2e
npm run test:integration
npm run test:live
```

Les tests E2E nécessitent un build à jour (`npm run build`) ; Playwright démarre le serveur sur le port 3100. La configuration utilise Chromium installé à `/usr/bin/chromium` dans cet environnement ; adapter `executablePath` pour une autre machine. Les tests mobiles sont des émulations Chromium, pas une certification Safari/iOS sur appareil réel.

Validation du 22 octobre 2026 : compilation et TypeScript réussis, 6 tests unitaires et 14 tests navigateur réussis. Les sept vues ont été vérifiées sans débordement horizontal à 320, 390, 768, 1024 et 1440 pixels. Les contrôles Axe WCAG A/AA automatisés passent sur ces vues et sur la première étape de l'assistant de profil, en configuration ordinateur et mobile. Cela ne remplace pas une vérification complète de l'accessibilité ni les essais sur appareils réels.

## Prochaines intégrations

Profils joueur en base, e-mails transactionnels, administration, affiliation et catalogue vérifié. Les paramètres commerciaux, le parcours parent et la visibilité des profils doivent être finalisés avant l'ouverture publique. L'analyse vidéo par IA est exclue du projet.

Le dossier `../Analyse/` conserve le cadrage métier. Les exemples du prototype ne fixent ni les prix ni les critères réels de lancement.

## Visuels

L'icône de marque vient du dossier Design fourni par le client. La photographie illustrative a été générée avec l'outil intégré Imagegen ; le brief et la provenance sont consignés dans `design-assets.json`. Les écussons sont fictifs. Le CV et l'interface identifient les données de démonstration.

## Direction artistique — révision 2

Refonte à partir de la charte et des logos du dossier Design : wordmark original, fond #0A0A0A, surfaces anthracite, blanc et vert électrique #28F041. Les titres utilisent Syne et les textes Inter, servis localement. La composition de l’accueil reprend la signature MAKE YOUR MOVE avec un tracé de connexion ; la carte joueur devient une carte d’identité sportive claire. Les fiches opportunités privilégient poste, niveau, lieu, date et coût. Les guides ont une mise en page éditoriale. Les polices condensées, les teintes olive, les faux écussons et les slogans répétés ont été retirés.

La photographie illustrative existante est affichée en noir et blanc par CSS. Aucun nouveau visuel généré n’a été ajouté pour cette révision. Sources et choix sont consignés dans `design-assets.json`.

## Mode carrière — révision 3

Carte joueur NEXT MOVE à écusson, illustration du maillot en SVG, vue du poste sur un terrain et statistiques déclarées du profil. Deux styles sont disponibles au départ (Volt, Carbone) ; Glace se débloque à 200 XP. Les styles sont conservés dans le navigateur.

Le chapitre de préparation comprend quatre missions : présentation (100 XP), premier favori (50 XP), téléchargement du CV (75 XP), guide marqué terminé (75 XP). Les XP sont récupérés une seule fois après réalisation de l’action. Les paliers de 100 XP représentent la préparation dans l’application, sans note sportive ni valeur monétaire. Aucun achat ne rapporte d’XP ; les crédits et leurs règles restent séparés. Ces seuils sont des choix de prototype, pas des paramètres commerciaux validés. Les récompenses en crédits et les missions récurrentes restent à cadrer.

Les sauvegardes des versions précédentes sont migrées sans perdre le profil ou les achats simulés. La réinitialisation efface aussi la progression. Les animations respectent la préférence de réduction des mouvements. `src/lib/career.ts`, `src/components/career-hub.tsx` et `src/app/career.css` regroupent cette expérience.

Validation de cette révision : compilation réussie, 9 tests unitaires et 16 tests navigateur, dont le parcours complet de déblocage du style Glace sans dépense de crédits. La carte apparaît en tête de l’accueil sur téléphone.

## Lisibilité des parcours — révision 4

Les cinq rubriques principales ont un descriptif dans le menu ordinateur et sont toutes accessibles directement dans la barre mobile. L’avatar ouvre l’espace personnel. L’accueil distingue les deux actions principales : répondre à une opportunité et contacter un club. Chaque parcours présente trois étapes ; le Réseau rappelle qu’un contact ne correspond pas nécessairement à un recrutement en cours.

Les objectifs de préparation se déplient à la demande pour alléger l’accueil, tout en conservant la carte joueur et la progression XP. Les favoris sont accessibles depuis les opportunités et les guides terminés sont identifiés.

Le logo original conserve ses proportions : les éléments du menu latéral ne peuvent plus être comprimés verticalement par Flexbox. Sur un écran peu haut, le menu défile au lieu d’écraser le logo.

Ajustement de la page Carrière : les deux raccourcis partagent désormais la largeur du bloc « Ta saison commence ici », ce qui remonte la colonne du profil à leur hauteur. Sur téléphone, la carte précède les raccourcis. Les barres natives du menu latéral sont masquées, le débordement horizontal est bloqué et le défilement vertical reste disponible à la molette, au pavé tactile et par navigation au clavier.

Validation du 23 octobre 2026 : compilation et TypeScript réussis, 20 tests navigateur réussis. Les nouveaux contrôles couvrent le logo à 600, 768 et 900 pixels de hauteur, les cinq destinations de la barre mobile et l’accès au profil et aux favoris. Les contrôles existants de parcours, de débordement horizontal et d’accessibilité automatisée passent également. Vérification visuelle de l’accueil ordinateur/mobile, du Réseau ordinateur et des Opportunités mobile. Les essais sur appareils réels restent à réaliser.

## Identité NEXT MOVE — révision 5

La page Carrière reprend les points ronds et la diagonale fluide du symbole client. L’affiche blanche et noire, la trajectoire verte, les accès sans encadrement et les cartes joueur mates remplacent les panneaux uniformes. La composition validée reste en place : raccourcis à la largeur du visuel principal, profil remonté à droite, carte en premier sur téléphone. Les trois styles Volt, Carbone et Glace conservent leurs actions et leurs conditions de déblocage.

Manrope remplace Inter pour la lecture ; Barlow Condensed remplace Syne pour les titres sportifs. Les fichiers sont servis localement, avec leurs licences OFL dans `public/fonts/licenses/`. Le logo client est inchangé. `src/app/identity.css` rassemble cette direction ; `design-assets.json` documente sa provenance et ses choix. Aucun nouveau visuel généré n’est ajouté.

Les animations sont brèves et sans boucle : arrivée de quelques pixels, tracé de connexion et réactions au survol. Le contenu reste opaque. La préférence de réduction des mouvements désactive les mouvements décoratifs. La typographie et la navigation sont communes aux autres vues ; les changements de composition sont limités à Carrière.

Validation : compilation et TypeScript réussis, 20 tests navigateur réussis. Contrôle visuel à 320, 390, 768, 1200 et 1440 pixels ; aucun débordement horizontal de page. Contrôles Axe supplémentaires réussis sur les trois styles de carte et leurs deux vues. Le mode de réduction des mouvements a été vérifié dans Chromium. Les limites des émulations navigateur décrites plus haut restent applicables.

## Moves, progression et opportunités — révision 6

« Moves » est le nom choisi pour la monnaie de l’interface : portefeuille, coûts, confirmations, abonnement et missions. La clé de sauvegarde interne `credits` reste inchangée pour conserver les anciens soldes. Les recharges restent simulées, sans paiement réel ni taux de conversion euros/Moves défini.

Le niveau NEXT MOVE apparaît près de l’avatar sur ordinateur et mobile. L’espace personnel détaille les XP et le prochain palier. Il mesure l’activité sur la plateforme, pas le niveau sportif. Les quatre objectifs de préparation restent à 300 XP ; deux missions d’action ajoutent 100 XP pour une première candidature enregistrée et 150 XP pour un contact acquis puis marqué « Contacté ». Ces deux missions s’appuient aussi sur les démarches déjà effectuées. Une simple recharge ou un déblocage de contact ne donne pas d’XP. La récompense est récupérée une seule fois, sans modifier le solde. Le plafond actuel est de 550 XP, soit le niveau 6, et le style Glace reste accessible à 200 XP au total. Ces montants sont des paramètres de prototype.

Les opportunités illustrées précèdent les missions d’action dans l’accueil. Deux nouvelles images WebP sont utilisées, avec prompts et provenance dans `design-assets.json`. Le catalogue fictif est isolé dans `src/lib/catalogue.ts` ; chaque offre possède une clôture ISO fixe et un visuel. Le temps restant se recalcule toutes les 30 secondes et au retour sur l’onglet ; il ne redémarre pas au rechargement. La date complète est affichée à l’heure de Paris. Une clôture atteinte bloque la candidature dans l’interface et dans le réducteur avant tout débit. Le serveur devra appliquer cette règle en production.

Validation : compilation réussie, 12 tests métier et 24 tests navigateur réussis. Les tests utilisent une horloge fixe pour ne pas dépendre du jour d’exécution. Les nouveaux cas couvrent la clôture exacte, l’expiration d’une fiche ouverte, la conservation du solde, les récompenses uniques, le niveau après rechargement de page et la navigation vers les missions. Vérification visuelle à 320, 390, 768, 1200 et 1440 pixels ; les contrôles de responsive et d’accessibilité automatisée passent.

## Retour à une identité sombre — révision 7

Les aplats blancs et vert pastel de Carrière sont remplacés par des surfaces anthracite. Le vert sert aux accents, à la progression et aux actions principales. Les photographies et les dates des opportunités restent visibles. Les titres condensés sont remplacés par Manrope, avec des tailles et des interlignes adaptés.

La carte joueur abandonne le maillot illustré pour une composition NEXT MOVE : découpe biseautée, logo original, monogramme, initiales et statistiques déclarées. « Ajouter ma photo » ouvre directement l’éditeur. Le portrait est facultatif, remplaçable et supprimable. Le navigateur valide JPG/PNG/WebP (8 Mo maximum), redimensionne l’image à 640 pixels maximum et la convertit en JPEG avant de la conserver dans le profil local. Aucun fichier n’est envoyé à un serveur. Les variantes Volt, Carbone et Glace restent sombres. Les sauvegardes précédentes migrent sans perdre les Moves ou la progression.

Validation : compilation réussie, 13 tests métier et 26 tests navigateur réussis (24 parcours existants, puis 2 parcours photo après correction d’un sélecteur de test). Contrôles de responsive et d’accessibilité automatisée réussis sur les vues principales et l’éditeur. Vérification visuelle à 320, 390, 768, 1200 et 1440 pixels, sans débordement horizontal. Les essais sur appareils réels restent à réaliser.

## Réseau guidé et personnages — révision 8

La page Réseau devient un parcours en trois temps : critères géographiques et sportifs, type d’accès, puis carte d’un interlocuteur. Freemium donne accès gratuitement aux contacts de secrétariat ; Classique regroupe les e-mails, les contacts jeunes et les agents ; Premium regroupe les téléphones directs des coachs, du staff et des décideurs. Les tarifs restent ceux d’un prototype, affichés avant confirmation. Il n’y a aucun tirage payant ou prix aléatoire.

Cinq personnages originaux illustrent les métiers (accueil, coaching, staff, recrutement, direction/agents). Ils ne représentent pas les véritables interlocuteurs. Les images, générées avec l’outil intégré image_gen puis optimisées en WebP de 800 pixels, se trouvent dans `public/images/network/`. Les prompts exacts et les sources figurent dans `network-art-direction.json`.

Les filtres région, catégorie, niveau et fonction se combinent. La catégorie générique des secrétariats reste compatible avec toutes les catégories de joueurs. Les compteurs reflètent les critères actifs. Un contact acquis disparaît de la sélection et reste accessible dans les démarches, sans nouvelle dépense. L’ouverture d’une fiche ne débite rien ; seule la confirmation de déblocage agit sur le portefeuille. Les protections contre un solde insuffisant et les doublons restent dans le réducteur. Freemium fonctionne avec un solde nul. Les anciennes acquisitions et leur historique sont conservés.

La révélation est une animation courte de la fiche obtenue, désactivée avec la préférence de réduction des mouvements. Le canal affiché est conservé : téléphone ou e-mail. Les coordonnées révélées sont explicitement fictives et non utilisables. Ce prototype reste entièrement local ; la dissimulation réelle des données, le contrôle d’accès et les achats devront être appliqués côté serveur lors du raccordement de la base de données.

Validation : compilation et TypeScript réussis, 14 tests métier et 30 scénarios navigateur validés sur ordinateur et mobile. La première exécution complète a été interrompue après les cas ordinateur ; les 15 cas mobiles ont été relancés avec succès, puis les contrôles Réseau et accessibilité ordinateur rejoués après le dernier ajustement de grille. Les nouveaux scénarios couvrent les filtres combinés, les résultats vides, l’annulation avant achat, l’absence de doublons, les soldes insuffisants et le Freemium à solde nul. Les contrôles Axe passent sur les vues principales, la confirmation et la révélation de contact. Vérification visuelle à 320, 390, 768, 1200 et 1440 pixels, sans débordement horizontal. Les essais sur appareils réels restent à réaliser.

## Mascotte de marque NEXT MOVE — révision 9

Les portraits humains de la révision 8 sont remplacés par un personnage non humain en forme de N, dessiné en SVG à partir du langage graphique du symbole NEXT MOVE. Le logo client reste inchangé. Une seule silhouette, les mêmes yeux et les mêmes proportions sont conservés pour les cinq rôles : accueil (salut et enveloppe), coaching (tableau tactique et sifflet), staff (chronomètre), recrutement (loupe), direction/agents (mallette).

Le composant `src/components/next-move-mascot.tsx` constitue la source commune. Les cinq SVG autonomes et modifiables sont dans `public/images/network-mascots/` et se régénèrent avec `node --import tsx scripts/export-mascots.tsx`. La direction graphique est documentée dans `network-art-direction.json`. Les anciennes images de personnes ont été retirées des fichiers publics ; cette révision n’utilise aucune nouvelle génération d’image raster.

Les gestes d’entrée, le clignement des yeux et les réactions au survol ou au focus sont courts et sans boucle. La préférence de réduction des mouvements les désactive. Les personnages sont décoratifs ; les rôles et critères restent disponibles sous forme de texte. Les filtres, tarifs et règles de déblocage sont conservés.

Validation : compilation et TypeScript réussis ; les 6 scénarios Réseau et accessibilité passent sur ordinateur et mobile après relance du serveur local interrompu. Vérification des trois accès, de l’absence de portraits humains dans les composants Réseau et de l’absence de débordement de page à 320, 390, 768, 1200 et 1440 pixels. L’animation d’entrée est active en mode normal et désactivée avec `prefers-reduced-motion: reduce`.

## Réseau simplifié — révision 10

Le catalogue remplace le grand visuel et les trois étapes. Recherche par mots-clés et région sont immédiatement accessibles ; catégorie, niveau, téléphone/e-mail et gamme sont facultatifs, sous « Filtres ». Les critères avancés actifs restent visibles et peuvent être retirés même quand le panneau est fermé. La recherche ignore les accents et reconnaît notamment « numéro coach » et « secrétaire ». Toutes les gammes sont présentées par défaut.

Chaque fiche réunit une petite mascotte N, la gamme, le canal, la région, les critères sportifs, le prix en Moves et le bouton de déblocage. Les cadres sobres et les étoiles distinguent Freemium, Classique et Premium. La confirmation est raccourcie ; elle conserve le prix, le solde et les règles d’accès. Les coordonnées et achats restent fictifs. Les contacts acquis restent disponibles dans les démarches sans nouvelle dépense.

La grille passe de trois à deux puis une colonne. Vérification visuelle de 320 à 1440 pixels, sans débordement horizontal ; le premier bouton de déblocage est visible dès l’arrivée à 320 et 390 pixels sur une hauteur de 844 pixels. Les essais sur appareils physiques restent à réaliser.

Validation : compilation et TypeScript réussis, 14 tests métier et 32 scénarios navigateur réussis après adaptation des anciens sélecteurs de tests. Les contrôles couvrent la recherche, les filtres combinés et retirables, les résultats vides, l’annulation, le solde insuffisant, le Freemium à zéro Move, la persistance et l’absence de double débit. Les scans Axe passent sur les vues, les filtres ouverts et les fenêtres de déblocage. Vérification visuelle de la confirmation sur mobile et des animations désactivées en mode de réduction des mouvements.

## Réseau : retour à une composition de marque — révision 11

Le Réseau reprend les codes de Carrière : charbon, vert NEXT MOVE, titres affirmés et trajectoire montante du logo. L’entrée illustrée est réintroduite dans un format court, suivie directement de la recherche. Les mascottes sont beaucoup plus présentes ; les encadrements, séparateurs de fiches et couleurs de gamme kaki/bleu/or disparaissent.

Les fiches utilisent cinq décors vectoriels originaux par métier : terrain tactique, repérage, préparation, progression et correspondance. La mascotte reste le personnage N existant, sans portraits humains ni nouvelles images générées. La gamme, le canal, les critères et le tarif restent lisibles avant déblocage. Le parcours de recherche et les règles d’achat de la révision 10 sont conservés.

Sur téléphone, l’illustration d’entrée se concentre sur un personnage et les fiches gardent un visuel généreux. Les filtres avancés sont sur une colonne pour éviter les libellés tronqués ; les contrôles gardent une marge de défilement devant la navigation fixe. Les animations sont courtes et respectent la réduction des mouvements.

Validation : compilation et TypeScript réussis. Les 8 scénarios Réseau/accessibilité passent sur ordinateur et mobile après correction d’un débordement décoratif et de la marge de défilement. Après le dernier ajustement d’espacement du personnage mobile, les 4 contrôles de responsive et d’erreurs/ressources navigateur passent sur le build final. Vérification visuelle à 320, 390, 768, 1200 et 1440 pixels ; aucune largeur de page excessive. Réduction des mouvements contrôlée à 320 pixels. Tests sur appareils physiques non réalisés.


## Clubhouse — refonte UI/UX, révision 12

La direction commune est désormais définie dans `src/app/foundation.css` : titres Barlow Condensed, texte Manrope, surfaces anthracite opaques et accents vert NEXT MOVE. Les fichiers typographiques restent hébergés localement. Les anciennes feuilles sont isolées dans `@layer legacy` pour conserver les détails fonctionnels des formulaires et modales. Les imports sont ordinaires ; les blocs `@layer` sont explicites pour fonctionner avec le compilateur de production Webpack comme avec Turbopack.

La Carrière possède une seule carte joueur dans le DOM, utilisable sur ordinateur, tablette et téléphone. L’affiche et les deux accès principaux ouvrent la page ; les opportunités occupent toute la largeur disponible et les missions sont regroupées. La carte reprend le monogramme original, un contour découpé et les statistiques déclarées ; les styles et le portrait restent personnalisables.

Le Réseau conserve une recherche immédiate, des critères combinables et un prix affiché avant confirmation. Les illustrations métiers sont plus présentes sur ordinateur ; sur téléphone, chaque contact devient une fiche horizontale compacte avec personnage, fonction, région, canal et tarif. Les gammes ne sont pas des tirages aléatoires. Les autres rubriques, les contrôles et les dialogues partagent la même typographie et les mêmes surfaces.

Les inspirations, les couleurs et la provenance des éléments sont consignées dans `design-assets.json`, entrée `clubhouse_v12`. Aucun nouveau portrait généré ni actif de marque d’un autre site n’a été ajouté. Les mouvements restent brefs et désactivables par la préférence système de réduction des animations.

Validation du 28 octobre 2026 : export de production et TypeScript réussis, 14 tests métier et 32 tests navigateur réussis. Après le dernier ajustement du menu, les 8 contrôles ciblés de navigation, d’accessibilité et de responsive sont passés (6 dans la première exécution, 2 après interruption du processus). Les sept vues sont contrôlées à 320, 390, 768, 1024 et 1440 pixels sans débordement horizontal. Captures inspectées sur ordinateur, tablette et téléphone ; préférence `prefers-reduced-motion` vérifiée. Les essais physiques sur iOS/Safari et Android restent à faire. Le prototype conserve ses données locales fictives et ne réalise aucun paiement réel.


## Accueil simplifié et XP automatiques — révision 13

L’entrée Carrière devient Accueil. Les chapitres, missions, célébrations et boutons de récupération d’XP sont retirés. Le niveau reste à côté de l’avatar ; son explication est regroupée dans l’espace personnel. Les composants `career-hub.tsx` et `action-missions.tsx` sont supprimés.

Le barème provisoire est centralisé dans `src/lib/career.ts` : 100 XP par candidature acceptée par le prototype, 50 XP par contact payant débloqué, 50 XP par guide marqué terminé. Chaque contact, candidature ou guide ne compte qu’une fois. Les points sont attribués dans la même transition que l’action réussie. Favoris, CV, modifications du profil, changement de statut d’un contact, contacts gratuits, recharges et opérations refusées ne donnent pas d’XP. Les niveaux progressent tous les 100 XP sans le plafond des anciennes missions. Le style Glace reste accessible à 200 XP.

Le format de progression passe en version 2, dans la même sauvegarde locale. Les anciens profils, achats et guides restent conservés. La migration retient le maximum entre les XP déjà récupérés et ceux des actions historiques éligibles, sans additionner les deux mécanismes. Elle ne se répète pas après sauvegarde. Les futurs achats réels et le suivi des cours devront être validés côté serveur ; ici, la fin d’un guide est déclarée avec le bouton existant.

Validation : compilation et TypeScript réussis, 14 tests métier et 32 tests navigateur réussis. Les nouveaux cas couvrent plusieurs achats successifs, les guides terminés, les doublons, les actions refusées, la migration et le déblocage du style Glace. Contrôles d’accessibilité et de responsive sur les sept vues conservés ; accueil ordinateur et espace personnel mobile inspectés visuellement.


## Comptes Supabase — révision 14

La route `/connexion/` propose inscription e-mail/mot de passe, connexion, confirmation par lien, récupération et changement du mot de passe, restauration de session et déconnexion de l’appareil. Le lien Connexion / Mon compte est accessible dans l’en-tête. La DA reprend les polices, les couleurs et la mascotte existantes.

Configuration locale : copier `.env.example` en `.env.local`, puis renseigner `NEXT_PUBLIC_SUPABASE_URL` et `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Seule la clé publique Publishable est utilisée. Ne jamais mettre de clé secret ou service_role dans une variable `NEXT_PUBLIC_`. `.env.local` reste ignoré par Git. Ces valeurs sont intégrées au JavaScript au moment du build : un changement exige une nouvelle compilation. Tout nouvel environnement de compilation doit recevoir ces deux variables avant le build.

Le SDK `@supabase/supabase-js` est fixé en 2.99.3 pour rester compatible avec Node 20 dans cet environnement. Le flux implicite documenté par Supabase convient à cet export entièrement client ; le SDK traite les liens de confirmation/récupération et retire les jetons du fragment de l’URL. Une migration SSR devra revoir la gestion de session et le flux PKCE. Le marqueur de récupération en sessionStorage est seulement un état d’interface ; l’autorisation est toujours vérifiée par Supabase.

Dans Supabase, Authentication → URL Configuration :

- Site URL : `https://next-move-studio-2210.benjamindeleuze22.chatgpt.site`
- Redirect URLs : `https://next-move-studio-2210.benjamindeleuze22.chatgpt.site/connexion/`
- Pour tester réellement les e-mails en local, ajouter temporairement `http://127.0.0.1:3100/connexion/`.

Quand le domaine final existe, ajouter son URL de retour et modifier Site URL. Cela ne recrée ni ne migre les utilisateurs. Configuration et délivrabilité des e-mails devront être validées avec un compte de test autorisé et le SMTP de lancement. Le réglage d’URL ne peut pas être modifié avec une clé publique.

**Périmètre :** seuls les comptes Auth sont réels. Les profils, favoris, achats, XP et soldes du prototype restent locaux et ne sont jamais transférés dans un compte. Aucune table métier n’a été créée ou lue avec cette intégration. Les formules affichées expliquent le fonctionnement cible ; aucun abonnement ni droit Premium n’est accordé par le navigateur. Le Vestiaire du prototype reste un aperçu, pas un contenu payant sécurisé. L’étape suivante est le schéma métier avec RLS, puis les paiements et webhooks Stripe. Ne pas utiliser les données ou protections du prototype pour une vente réelle.

L’aperçu Sites reste privé au propriétaire : le compte Supabase à l’intérieur ne modifie pas les permissions d’accès de l’hébergement.

Vérification distante : l’endpoint Auth settings du projet répond HTTP 200 avec inscription e-mail activée et confirmation obligatoire. Aucun utilisateur de test n’a été créé et aucun e-mail réel n’a été envoyé automatiquement. Les scénarios navigateur d’authentification utilisent des réponses Supabase simulées, sans interroger les données réelles : inscription et URL de retour, erreur de connexion, session restaurée, déconnexion, récupération après rechargement, mots de passe différents, lien expiré et limite de tentatives. Le test complet par e-mail reste à réaliser après configuration des URLs.

Validation du 30 octobre 2026 : compilation de production et typage réussis ; 14 tests métier, 10 tests navigateur Auth (5 scénarios sur ordinateur et mobile) et 6 contrôles existants de navigation/accessibilité réussis. Les captures ordinateur et téléphone ont été inspectées ; formulaire sans débordement horizontal à 320, 390, 768 et 1440 pixels. Le formulaire d’inscription et l’espace connecté passent Axe WCAG A/AA. Les tests Auth restent simulés ; ils ne valident pas la délivrabilité réelle des e-mails.

## Menu de compte intégré — révision 15

Une fois connecté, « Mon compte » ouvre désormais un menu dans l’en-tête : profil joueur, Moves, présentation du Premium et déconnexion de l’appareil. Les actions utilisent les vues et fenêtres existantes. Le menu se ferme au clic extérieur, à la sortie du focus et avec Échap ; Échap rend le focus au bouton. Sur téléphone, sa largeur reste dans l’écran.

La page intermédiaire « Bienvenue dans le club » est retirée : connexion, confirmation e-mail et visite de `/connexion/` avec une session active ramènent à l’accueil. Les liens de récupération restent sur le formulaire jusqu’à l’enregistrement du nouveau mot de passe, y compris après rechargement. Le menu rappelle que le profil et les Moves sont encore des données de démonstration ; cette modification ne crée ni solde réel ni droit Premium.

Validation : compilation et typage réussis ; 14 tests navigateur Auth/navigation réussis sur ordinateur et mobile. Le menu connecté passe les contrôles Axe, sa géométrie est vérifiée à 320, 390, 768 et 1440 pixels, et les captures ordinateur/téléphone ont été inspectées. Les requêtes Auth de ces tests sont simulées : aucun e-mail ni compte de test réel n’a été créé.

## Portraits anonymes du réseau — révision 16

Le personnage en N est remplacé par des bustes adultes illustrés, avec une tête sombre sans traits et un point d’interrogation discret. Six tenues différencient coach, adjoint, préparateur physique, recruteur, direction et secrétariat. Le petit N reste une signature sur les vêtements. Les mêmes portraits sont utilisés dans les cartes, les détails, l’en-tête Réseau et l’inscription ; les petites vignettes ont un cadrage rapproché.

Les illustrations restent des SVG originaux modifiables dans `src/components/next-move-mascot.tsx`. Aucun portrait photographique ou visage identifiable n’est utilisé. Les dégradés et masques ont des identifiants propres à chaque instance pour éviter les conflits entre cartes et fenêtre de détail. Les poses inclinées, saluts et rebonds de la mascotte précédente sont supprimés ; seule l’opacité du « ? » réagit légèrement au survol, avec respect du mouvement réduit.

Le préparateur dispose de sa propre variante `trainer`, également prise en compte par la recherche. Les identifiants des contacts, tarifs, filtres et déblocages sont conservés. Provenance et variantes consignées dans `design-assets.json`.

Validation : compilation et typage réussis, 14 tests métier et 6 tests navigateur du Réseau réussis. Les six tenues, le Réseau ordinateur/téléphone, l’inscription et le détail rapproché ont été inspectés visuellement. Aucun débordement à 320, 390, 768 ou 1440 pixels ; aucun identifiant SVG dupliqué dans le catalogue. Axe WCAG A/AA passe sur le détail final et l’inscription, et `prefers-reduced-motion` désactive bien la transition des portraits.

## Finition des portraits — révision 17

Les six silhouettes validées sont conservées. La finition ajoute une lumière cohérente sur les épaules et le buste, une trame textile discrète, des plis, des coutures, du relief sur les cols et des détails sur les accessoires. La signature N est intégrée à un petit écusson cousu ou à une épingle de revers ; le contour de la tête et le tracé du « ? » sont affinés. Les cadrages, tenues, rôles et interfaces restent identiques.

La finition utilise uniquement les tracés, dégradés et motifs du SVG partagé, sans filtres de flou ni animation supplémentaire. Validation : compilation et typage réussis ; comparaison visuelle des six tenues, du catalogue, des détails et de l’inscription. Aucun débordement à 320, 390, 768 et 1440 pixels ; aucune référence SVG manquante ni aucun identifiant dupliqué dans le catalogue.

Les 6 tests navigateur Réseau passent sur ordinateur et mobile, y compris l’accessibilité de la fenêtre de contact et les parcours de déblocage existants.

## Joueur par défaut et en-tête simplifié — révision 18

La silhouette anonyme possède désormais une tenue de joueur : maillot NEXT MOVE avec accents verts. Elle remplace les initiales et l’ancien visuel N quand aucune photo n’est définie, dans la carte joueur commune à l’accueil et au profil, l’avatar supérieur et l’éditeur de photo. Une photo ajoutée prend la priorité ; son retrait rétablit la silhouette. Le cadrage de l’avatar est adapté à sa petite taille.

Le bouton de recherche générale, sa fenêtre, son état et l’écouteur Ctrl/Commande K sont supprimés. La recherche et les filtres propres au Réseau sont conservés. Le logo original garde ses proportions et son fichier ; sa composition à l’écran élimine le rectangle noir sur les surfaces sombres, sans redessiner la marque.

Validation : compilation et typage réussis, 8 tests navigateur réussis sur ordinateur et mobile. Ils couvrent ajout/rechargement/retrait de photo avec restauration du joueur par défaut, navigation, proportions du logo et accessibilité des sept vues et de l’éditeur. Inspection visuelle de l’accueil, du profil, du logo et du petit avatar. Aucun débordement à 320, 390, 768 et 1440 pixels. Ctrl K et Commande K ne sont plus interceptés par l’application.

## Fiche joueur remontée sur l’accueil — révision 19

Le bouton Créer/Modifier mon profil placé à côté du titre de l’accueil est retiré. Le titre et son introduction sont intégrés à la colonne principale : la colonne du profil commence désormais au même niveau, sans espace réservé au-dessus. Sur téléphone, le contenu remonte avec la suppression du bouton. Le réglage « Modifier ma carte joueur » reste disponible à droite de « Ton profil », ainsi que les accès existants à la photo et à la page profil.

Validation : compilation et typage réussis ; les 2 tests ordinateur/mobile confirment l’édition, l’enregistrement et la restauration du profil depuis le bouton conservé. Captures inspectées sur ordinateur et téléphone ; aucun débordement à 320, 390, 768 et 1440 pixels. Les contrôles Axe de l’accueil passent sur ordinateur et mobile.

## Opportunités à parcourir par gestes — révision 20

La page Opportunités présente une carte à la fois. Un glissement à gauche passe à la suivante ; un glissement à droite l’ajoute aux favoris. Les boutons Passer/Garder offrent les mêmes actions et un retour arrière annule le dernier choix, sans retirer un favori enregistré auparavant. En fin de sélection, le joueur peut ouvrir ses favoris ou revoir les cartes. Changer les filtres recommence la sélection ; les cartes passées ne sont pas supprimées du catalogue.

Le geste ne débite aucun Move et ne crée aucune candidature. La fiche conserve les critères, la date limite et la confirmation existante. Les favoris restent une grille et l’accueil conserve ses cartes. Sur téléphone, les filtres sont deux sélecteurs compacts ; sur ordinateur, la carte associe photo et contenu côte à côte. Le défilement vertical, les gestes annulés, les boutons au clavier et la préférence de mouvement réduit sont pris en compte.

Validation : compilation et typage réussis ; 10 tests de parcours passent sur ordinateur/mobile, dont les gestes tactiles Chromium, le retour arrière, les favoris persistants, les filtres, la fin de sélection et la candidature débitée une seule fois. Les contrôles Axe des sept vues et de l’éditeur passent dans les deux formats. Aucun débordement sur les vues testées entre 320 et 1440 pixels. Captures de la nouvelle page inspectées sur téléphone et ordinateur. Données et transactions toujours de démonstration.

## Opportunités sans catégories — révision 21

Toutes les opportunités sont parcourues dans un seul jeu de cartes, sans filtres de type ou de région sur la page de découverte. Le total d’offres, le compteur de position et le badge numérique du menu Opportunités sont retirés. Les favoris, le retour arrière et la confirmation de candidature restent disponibles ; la mention de démonstration figure sous les cartes.

## Textes d’interface allégés — révision 22

Le bloc « Comment ça marche ? » est supprimé des Opportunités et des favoris. Nettoyage des consignes répétées sur l’accueil, le profil, les démarches, le réseau, le menu du compte et le parcours d’édition du profil. Les états vides gardent leur titre et leur action ; les titres du formulaire deviennent Identité, Parcours sportif et Présentation. Le rappel sous les boutons de swipe est retiré, la consigne initiale restant visible.

Les conditions de candidature, les coûts, les limites des contacts et les mentions de simulation au moment des transactions sont conservés avec des formulations plus courtes. Les guides, les erreurs de formulaire et les informations utiles à la saisie restent disponibles.

## Photos d’opportunités en couleur — révision 23

Les photos retrouvent leurs couleurs et leur luminosité d’origine dans les cartes de l’accueil, le défilement des Opportunités et les favoris. Les filtres de désaturation et d’assombrissement sont retirés. Les échéances et le statut des candidatures restent la référence pour distinguer les offres ouvertes et closes.

## Déploiement VPS et corrections — révision 24

L'export statique est abandonné : les webhooks Stripe et les opérations serveur à venir exigent un serveur Node. L'application écoute sur `127.0.0.1:3310` (`npm start`) derrière Caddy, sur `https://nextmoov.fr`, protégée par mot de passe et hors index tant que le catalogue reste fictif. Configuration : `/etc/caddy/sites/nextmove.caddy`. Identifiants : `/root/NextMove/preview-acces.txt`. Après une modification : `npm run build`, puis redémarrer le serveur. Le lien de retour de cette adresse doit être ajouté dans Supabase (Authentication → URL Configuration) : `https://nextmoov.fr/connexion/`.

Corrections : le retour navigateur ramène à l'accueil et ferme une fenêtre ouverte ; une adresse inconnue ouvre l'accueil ; les offres closes quittent le jeu de cartes et l'accueil, et restent dans les favoris et les démarches ; les dates fictives sont repoussées à mars 2027 ; « places disponibles » et « places retenues » deviennent « joueurs retenus » ; numéro des guides sans chevauchement sur téléphone ; espacement des démarches ; favicon généré depuis le logo ; filtres masqués quand aucun favori n'existe.

## Paiements Stripe en mode test — révision 25

Un joueur connecté s'abonne, recharge, débloque, lit et résilie pour de vrai, en mode test Stripe. Le solde est la somme du journal `moves_ledger` (migration `supabase/migrations/20261101120000_moves.sql`) ; le navigateur n'envoie jamais un prix ni un nombre de Moves.

Routes, toutes avec le jeton Supabase du joueur (`Authorization: Bearer`) sauf le webhook :

- `GET /api/account` : solde, offre, mouvements et achats.
- `POST /api/checkout` : adresse Stripe Checkout d'une offre ou d'un pack ; un abonné actif est renvoyé vers le portail.
- `POST /api/portal` : adresse du portail client Stripe (résiliation, carte, factures, changement d'offre).
- `POST /api/spend` : dépense sur un contact ou une candidature, au prix du catalogue serveur.
- `GET /api/guides/[id]` : texte d'un guide, 403 sans offre Medium ou Premium active.
- `POST /api/stripe/webhook/` : signature vérifiée sur le corps brut. Seule cette route crédite les Moves et synchronise l'abonnement ; une erreur renvoie 500 pour que Stripe réessaie.

`trailingSlash: true` répond 308 sans la barre finale. Stripe ne suit pas les redirections : l'adresse du webhook se termine donc par `/`. Le navigateur, lui, suit le 308 avec sa méthode, son corps et son en-tête `Authorization` (vérifié sur `/api/checkout`, `/api/spend` et `/api/portal`).

Variables de `.env.local`, sans `NEXT_PUBLIC_` donc jamais lues par le code client : `SUPABASE_SERVICE_ROLE_KEY`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`. Plus `NEXT_PUBLIC_SITE_URL` pour les retours de paiement. Caddy n'applique plus le mot de passe de préversion à `/api/*`.

Mise en place : `node --import tsx scripts/stripe-setup.ts`. Le script suit la clé de `.env.local` (`sk_test_` ou `sk_live_`), annonce le mode dans lequel il travaille, et se relance sans risque : produits, prix par `lookup_key`, portail, webhook. Il corrige l'adresse d'un webhook existant sans changer son secret.

Essai réel : `npm run test:live` (`tests/e2e/stripe-live.spec.ts`, configuration `playwright.live.config.ts`, hors `npm run test:e2e`). Il vise l'adresse de préversion, sur téléphone et ordinateur, avec la page Stripe hébergée et les vraies livraisons du webhook : Premium +45, pack +10, contact débité, guide lu, résiliation au portail, puis renouvellement refusé sur horloge de test Stripe. Comptes, clients et horloges de test sont supprimés à la fin. Aucun e-mail réel n'est envoyé. La carte `4000 0000 0000 0341` y est représentée par son jeton Stripe `pm_card_chargeCustomerFail`.

**Reste simulé :** catalogue de contacts et d'opportunités, coordonnées, candidatures (rien n'est envoyé à un club), profil joueur. Le remboursement d'une opportunité annulée reste un appel manuel à `refund_purchase`, et un remboursement Stripe ne retire pas les Moves.

**Échec de paiement :** les droits restent pendant les relances et un bandeau invite à changer de carte. Mesuré en mode test sur horloge : 9 tentatives en 14 jours, puis abonnement `canceled`, Vestiaire fermé, Moves conservés. L'API Stripe n'expose pas ce réglage et il peut différer en mode live : à vérifier avant l'ouverture dans le tableau de bord Stripe, Billing → Revenue recovery → Retries, « If all retries for a payment fail » sur « Cancel the subscription ».

**Bloquant avant le mode live :** CGV/CGU, renonciation au droit de rétractation pour un contenu livré immédiatement, déclaration de majorité ou accord parental à l'achat, mentions sur le catalogue réel (à régler avec l'avocat) ; activation du compte Stripe live, qui n'accepte pas encore de paiements ; clés et webhook live ; réglage des relances ci-dessus ; domaine définitif à la place de l'adresse de préversion.

## Espace d'administration — révision 26

`/admin` permet à l'équipe d'ajouter, modifier, masquer ou supprimer des opportunités, des clubs et leurs contacts, et les guides du Vestiaire, sans reconstruire le site. Un lien « Administration » apparaît dans le menu de compte des administrateurs.

**Qui est administrateur :** deux niveaux. Les *propriétaires* sont les adresses confirmées listées dans `ADMIN_EMAILS` de `.env.local`, séparées par des virgules (après un changement : `systemctl restart nextmove`, sans reconstruction). Un propriétaire donne ou retire l'accès à un autre compte confirmé depuis `/admin` → Joueurs (« Donner l'accès admin », enregistré dans `app_metadata.admin` du compte, que seul le serveur peut écrire), et peut y supprimer un compte (l'abonnement Stripe est arrêté d'abord). Chaque route `/api/admin/*` vérifie ce droit ; le lien du menu n'est qu'un raccourci.

**Où vit le contenu :** table `content_items` (migration `supabase/migrations/20261119100000_content.sql`), lue et écrite par le serveur seulement. Une ligne ajoute un élément ou remplace l'élément d'origine du même identifiant ; `hidden` le retire de l'app ; supprimer la ligne d'un élément d'origine le rétablit. La colonne `private` porte les coordonnées d'un contact et le texte d'un guide : elle ne sort que par `/api/contacts/[id]` (contact débloqué), `/api/guides/[id]` (offre Medium ou Premium) et `/api/admin/private`. Les images envoyées vont dans le bucket public `content` de Supabase Storage.

**Comment l'app le lit :** au démarrage, `loadContent()` appelle `/api/content/` et pose le résultat sur le catalogue embarqué (`src/lib/content.ts`). Si le service ne répond pas en 2,5 s, l'app s'ouvre sur le catalogue embarqué. Les prix et les droits sont toujours relus côté serveur (`serverCatalogue()`). La version de test (`NEXT_PUBLIC_CATALOGUE=demo`) ignore la base.

Tests : `tests/admin.integration.ts` (vraie base, nettoyée en fin d'essai) et `tests/e2e/admin.spec.ts`.

**Limites :** la page de vente et l'écran de connexion sont générés à la construction et gardent le catalogue embarqué. Une ville absente de `src/lib/geo.ts` est placée au centre de sa région sur la carte. Les cinq points de l'image du Vestiaire restent liés à leurs guides d'origine. Aucune notification n'est envoyée aux joueurs à la publication.

## Recherche automatique de contacts — révision 27

Le moteur de `../scraper` (service `nextmove-scraper`, voir son README) visite en continu les sites officiels des clubs et dépose ce qu'il trouve par `POST /api/ingest/`, signé par `SCRAPER_TOKEN`. Rien n'est publié : tout attend dans l'onglet « À vérifier » de `/admin`.

Tables (migration `20261120100000_findings.sql`) : `scraped_clubs` (sites suivis, état de la dernière visite, logo repéré) et `contact_findings` (une ligne par numéro ou adresse, `pending`, `approved` ou `rejected`). Une valeur déjà publiée ou déjà rejetée n'est jamais reproposée.

Valider un contact crée le club s'il est nouveau, puis le contact avec les règles de `src/lib/contact-rules.ts` (libellé, niveau d'accès, prix), partagées avec `npm run import:clubs`. Les coordonnées vont dans la colonne `private`. « Utiliser ce logo » télécharge le logo repéré, le réencode en WebP et le range dans le bucket `content`.

Tests : `tests/findings.integration.ts`, `tests/e2e/admin.spec.ts`, et `npm test` dans `../scraper`.
