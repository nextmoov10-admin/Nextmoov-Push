import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";
import { publisher } from "@/lib/legal";
import { publicRobots } from "@/lib/site";
import "../landing.css";
import "../legal.css";

export const metadata: Metadata = {
  title: "Politique de confidentialité | NextMoov",
  description:
    "Quelles données NextMoov collecte, pourquoi, combien de temps, avec quels prestataires, et comment exercer vos droits.",
  alternates: { canonical: "/confidentialite/" },
  robots: publicRobots,
};

export default function Page() {
  const mail = <a href={`mailto:${publisher.email}`}>{publisher.email}</a>;
  return (
    <LegalPage
      title="Politique de confidentialité"
      intro={
        <p>
          <strong>En bref.</strong> Nous collectons le strict nécessaire pour faire fonctionner votre compte et
          votre abonnement. Aucune publicité, aucun traceur de réseau social, aucune revente de vos données. Nous
          comptons les visites du site sans cookie et sans vous identifier. Vous pouvez tout faire supprimer en écrivant à {mail}.
        </p>
      }
    >
      <h2>1. Responsable du traitement</h2>
      <p>
        {publisher.person}, {publisher.status}, exerçant sous le nom commercial {publisher.tradeName},{" "}
        {publisher.address}, SIRET {publisher.siret}. Pour toute question ou pour exercer vos droits : {mail}.
      </p>
      <p>
        Cette politique concerne les <strong>utilisateurs du site</strong> (joueurs, parents, visiteurs). Si vous
        êtes entraîneur, recruteur ou dirigeant et que vos coordonnées figurent dans le Réseau, la page{" "}
        <a href="/personnes-referencees/">Vous êtes référencé ?</a> vous est destinée.
      </p>

      <h2>2. Les données que nous traitons, et pourquoi</h2>
      <div className="lg-scroll" tabIndex={0} role="region" aria-label="Tableau des données traitées, défilement horizontal possible">
        <table>
          <thead>
            <tr>
              <th scope="col">Données</th>
              <th scope="col">À quoi elles servent</th>
              <th scope="col">Base légale</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">Adresse e-mail, prénom</th>
              <td>Créer le compte, vous envoyer le lien de connexion et les messages liés à votre abonnement</td>
              <td>Exécution du contrat</td>
            </tr>
            <tr>
              <th scope="row">Profil de joueur que vous remplissez</th>
              <td>
                Nom, âge, poste, pied fort, taille, club, niveau, ville et région, objectif, statistiques,
                présentation, lien vidéo, photo : afficher votre espace et générer votre carte joueur
              </td>
              <td>Exécution du contrat</td>
            </tr>
            <tr>
              <th scope="row">Abonnement et Moves</th>
              <td>
                Formule, état et échéance de l’abonnement, historique des Moves crédités et utilisés, contacts
                débloqués, démarches suivies, signalements de contacts
              </td>
              <td>Exécution du contrat</td>
            </tr>
            <tr>
              <th scope="row">Paiement</th>
              <td>
                Le paiement est traité par Stripe. Nous recevons un identifiant client, le montant et le statut
                du paiement, jamais le numéro de carte. Si un parent règle, son adresse e-mail est traitée par
                Stripe pour le reçu
              </td>
              <td>Exécution du contrat, obligation légale (comptabilité)</td>
            </tr>
            <tr>
              <th scope="row">Vos messages</th>
              <td>Répondre à vos demandes adressées par e-mail</td>
              <td>Intérêt légitime</td>
            </tr>
            <tr>
              <th scope="row">Données techniques</th>
              <td>
                Adresse IP et journaux du serveur : sécurité du site, prévention de la fraude et des abus
              </td>
              <td>Intérêt légitime</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p>
        Les champs du profil sont facultatifs, à l’exception de l’adresse e-mail. Nous ne vous demandons aucune
        donnée de santé et vous invitons à ne pas en indiquer dans votre présentation. Nous ne prenons aucune
        décision automatisée vous concernant et ne faisons aucun profilage publicitaire.
      </p>

      <h2>3. Joueurs mineurs</h2>
      <p>
        L’abonnement d’un joueur mineur est souscrit et réglé par son représentant légal, qui autorise à cette
        occasion le traitement des données du mineur décrit ici. Avant 15 ans, cette autorisation est
        indispensable. Le représentant légal peut à tout moment consulter, faire corriger ou faire supprimer les
        données du mineur en écrivant à {mail}.
      </p>
      <p>
        Le profil et la carte joueur ne sont pas publiés par {publisher.brand} : ils ne sont visibles que dans
        l’espace du joueur, qui choisit seul de partager sa carte.
      </p>

      <h2>4. Qui reçoit vos données</h2>
      <p>Vos données ne sont ni vendues, ni louées, ni transmises à des annonceurs. Elles sont accessibles :</p>
      <ul>
        <li>à l’équipe de {publisher.brand}, dans la limite de ce qui est nécessaire ;</li>
        <li>
          à nos prestataires, qui agissent sur nos instructions :
          <ul>
            <li>
              <strong>Hostinger</strong> (Hostinger Operations, UAB, Lituanie) : hébergement du site, serveur
              situé en France ;
            </li>
            <li>
              <strong>Supabase</strong> (Supabase, Inc.) : base de données, comptes et e-mails de connexion,
              données hébergées en France (Paris) ;
            </li>
            <li>
              <strong>Stripe</strong> (Stripe Payments Europe, Ltd., Irlande) : paiement et gestion des
              abonnements ;
            </li>
          </ul>
        </li>
        <li>aux autorités, lorsque la loi l’exige.</li>
      </ul>
      <p>
        <strong>Les clubs et les contacts du Réseau ne reçoivent aucune donnée de notre part.</strong> Ils ne
        connaissent de vous que ce que vous leur écrivez vous-même.
      </p>

      <h2>5. Transferts hors de l’Union européenne</h2>
      <p>
        Vos données sont hébergées en France. Supabase et Stripe appartiennent toutefois à des groupes établis
        aux États-Unis ; certaines données peuvent y être traitées ou y être accessibles. Ces transferts sont encadrés par les clauses contractuelles types de la Commission européenne
        et, lorsque le prestataire y adhère, par le cadre de protection des données UE–États-Unis. Vous pouvez
        en obtenir le détail en écrivant à {mail}.
      </p>

      <h2>6. Combien de temps</h2>
      <div className="lg-scroll" tabIndex={0} role="region" aria-label="Tableau des durées de conservation, défilement horizontal possible">
        <table>
          <thead>
            <tr>
              <th scope="col">Données</th>
              <th scope="col">Durée de conservation</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">Compte, profil, Moves, contacts débloqués</th>
              <td>
                Tant que le compte existe. Supprimés à la fermeture du compte, ou après trois ans sans connexion
              </td>
            </tr>
            <tr>
              <th scope="row">Commande commencée sans paiement</th>
              <td>Trente jours</td>
            </tr>
            <tr>
              <th scope="row">Factures et écritures de paiement</th>
              <td>Dix ans (obligation comptable)</td>
            </tr>
            <tr>
              <th scope="row">Vos messages</th>
              <td>Trois ans après le dernier échange</td>
            </tr>
            <tr>
              <th scope="row">Journaux techniques</th>
              <td>Douze mois au plus</td>
            </tr>
          </tbody>
        </table>
      </div>

      <h2>7. Cookies et stockage sur votre appareil</h2>
      <p>
        {publisher.brand} n’utilise <strong>aucun cookie publicitaire, de mesure d’audience ou de réseau
        social</strong>. Le site enregistre uniquement sur votre appareil ce qui est strictement nécessaire à son
        fonctionnement : votre session de connexion et quelques préférences (par exemple le club ou la formule
        que vous étiez en train de consulter). Ces éléments ne servent à aucun suivi et ne nécessitent pas votre
        consentement ; c’est pourquoi aucun bandeau ne vous est présenté.
      </p>
      <p>
        <strong>Mesure de fréquentation.</strong> Pour savoir combien de personnes visitent le site et d’où
        elles viennent, nous comptons les pages vues nous-mêmes, sans cookie et sans rien enregistrer sur votre
        appareil. Nous ne conservons que des totaux par jour (nombre de visites, pages consultées, site de
        provenance) : ni votre adresse IP, ni un identifiant qui permettrait de vous reconnaître d’un jour à
        l’autre, ni un profil. Aucun outil tiers n’est utilisé et rien n’est transmis à un tiers. Si votre
        navigateur signale que vous refusez le suivi (« Do Not Track » ou « Global Privacy Control »), votre
        visite n’est pas comptée.
      </p>
      <p>
        La page de paiement est hébergée par Stripe, qui y dépose ses propres cookies nécessaires au paiement et
        à la lutte contre la fraude.
      </p>

      <h2>8. Sécurité</h2>
      <p>
        Les échanges avec le site sont chiffrés (HTTPS). La connexion se fait par mot de passe ou par lien envoyé à
        votre adresse e-mail ; les mots de passe ne sont jamais conservés en clair. Les coordonnées du Réseau et les données de paiement ne sont jamais
        envoyées au navigateur sans y être autorisées. L’accès aux données est limité aux personnes qui en ont
        besoin. Si un incident mettait vos données en danger, nous vous en informerions ainsi que la CNIL, dans
        les conditions prévues par la loi.
      </p>

      <h2>9. Vos droits</h2>
      <p>Vous pouvez, à tout moment et gratuitement :</p>
      <ul>
        <li>accéder à vos données et en obtenir une copie ;</li>
        <li>les faire corriger ;</li>
        <li>les faire supprimer et fermer votre compte ;</li>
        <li>vous opposer à un traitement fondé sur notre intérêt légitime, ou en demander la limitation ;</li>
        <li>récupérer les données que vous nous avez fournies dans un format réutilisable (portabilité) ;</li>
        <li>donner des instructions sur le sort de vos données après votre décès.</li>
      </ul>
      <p>
        Écrivez à {mail} depuis l’adresse du compte. Nous répondons dans un délai d’un mois. Si la réponse ne
        vous satisfait pas, vous pouvez saisir la CNIL :{" "}
        <a href="https://www.cnil.fr/fr/plaintes" rel="noopener noreferrer">
          cnil.fr/fr/plaintes
        </a>
        .
      </p>

      <h2>10. Évolution de cette politique</h2>
      <p>
        Toute modification importante est annoncée sur le site ou par e-mail avant son entrée en vigueur. La
        date de dernière mise à jour figure en haut de cette page.
      </p>
    </LegalPage>
  );
}
