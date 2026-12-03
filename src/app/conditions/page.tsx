import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";
import { publisher } from "@/lib/legal";
import { CONTACT_MOVES, formatPrice, plans, type PlanId } from "@/lib/plans";
import { publicRobots } from "@/lib/site";
import "../landing.css";
import "../legal.css";

export const metadata: Metadata = {
  title: "Conditions générales d’utilisation et de vente | NextMoov",
  description:
    "Abonnement, Moovs, résiliation, rétractation, usage des coordonnées : les règles du service NextMoov.",
  alternates: { canonical: "/conditions/" },
  robots: publicRobots,
};

const planIds = Object.keys(plans) as PlanId[];

export default function Page() {
  const mail = <a href={`mailto:${publisher.email}`}>{publisher.email}</a>;
  return (
    <LegalPage
      title="Conditions générales d’utilisation et de vente"
      intro={
        <>
          <p>
            <strong>L’essentiel en six lignes.</strong> {publisher.brand} est un annuaire de coordonnées
            professionnelles de clubs de football, tirées de sources publiques. Vous vous abonnez au mois, sans
            engagement, et vous résiliez quand vous voulez. 1 Moov débloque 1 contact. Un contact qui n’est plus
            le bon vous est recrédité. Les coordonnées servent à votre propre démarche de joueur, à rien d’autre.
            Nous ne garantissons ni réponse, ni essai, ni signature.
          </p>
          <p>Ce résumé ne remplace pas les conditions ci-dessous, qui seules font foi.</p>
        </>
      }
    >
      <h2>1. Qui sommes-nous</h2>
      <p>
        Le site nextmoov.fr et le service {publisher.brand} (le « Service ») sont édités par {publisher.person},{" "}
        {publisher.status}, exerçant sous le nom commercial {publisher.tradeName}, {publisher.address},{" "}
        {publisher.rcs}, SIRET {publisher.siret} (« {publisher.brand} », « nous »). Contact : {mail}.
      </p>
      <p>
        Les présentes conditions régissent l’utilisation du Service et toute souscription payante. Elles
        s’appliquent à toute personne qui utilise le site (l’« Utilisateur », « vous »). En créant un compte ou
        en souscrivant un abonnement, vous les acceptez.
      </p>

      <h2>2. Définitions</h2>
      <ul>
        <li>
          <strong>Réseau</strong> : l’annuaire des clubs et de leurs contacts consultable sur le Service.
        </li>
        <li>
          <strong>Contact</strong> : la fiche d’une personne exerçant une fonction dans un club (entraîneur,
          recruteur, responsable de catégorie, dirigeant) et la coordonnée professionnelle permettant de la
          joindre (e-mail ou téléphone).
        </li>
        <li>
          <strong>Moov</strong> : l’unité de compte du Service. {CONTACT_MOVES} Moov permet de débloquer{" "}
          {CONTACT_MOVES} Contact.
        </li>
        <li>
          <strong>Abonnement</strong> : la formule mensuelle payante qui ouvre l’Espace membre et crédite des
          Moovs chaque mois.
        </li>
        <li>
          <strong>Espace membre</strong> : la partie du Service réservée aux titulaires d’un Abonnement en
          cours, où se trouvent le Réseau, les Contacts débloqués, les opportunités, le suivi des démarches et
          la carte joueur.
        </li>
        <li>
          <strong>Vestiaire</strong> : les contenus d’aide inclus dans certaines formules (modèle de message,
          conseils).
        </li>
      </ul>

      <h2>3. Ce que fait le Service, et ce qu’il ne fait pas</h2>
      <p>
        Le Service vous permet de rechercher gratuitement un club, de voir quelles fonctions y sont référencées,
        puis, avec un Abonnement, de débloquer la coordonnée d’un Contact pour lui écrire ou l’appeler
        vous-même. Il propose aussi une carte joueur, un suivi de vos démarches et, selon la formule, le
        Vestiaire.
      </p>
      <p>
        <strong>L’Espace membre est réservé aux abonnés.</strong> La recherche d’un club est ouverte à tous,
        sans compte. Tout le reste suppose un Abonnement en cours : il n’existe pas de formule gratuite, et un
        compte sans Abonnement ne donne accès qu’au choix d’une formule.
      </p>
      <p>
        <strong>{publisher.brand} est un fournisseur d’informations.</strong> Il n’est lié à aucun club, ligue,
        district ou fédération. Il n’intervient pas dans vos échanges avec les clubs, ne vous recommande pas
        auprès d’eux, ne négocie rien en votre nom et ne perçoit aucune rémunération liée à un essai, une licence
        ou un contrat. Il n’exerce pas l’activité d’agent sportif au sens de l’article L. 222-7 du Code du sport.
      </p>
      <p>
        <strong>Aucun résultat n’est promis.</strong> Débloquer un Contact vous donne un moyen de joindre une
        personne ; cela ne garantit ni réponse, ni essai, ni recrutement, ni signature. Le résultat dépend de
        votre niveau, de votre démarche et de la décision du club.
      </p>

      <h2>4. Compte, âge et représentant légal</h2>
      <p>
        L’Abonnement est souscrit par une personne majeure. Un joueur mineur utilise le Service avec l’accord et
        sous la responsabilité de son représentant légal (parent ou tuteur), qui souscrit et règle l’Abonnement,
        notamment au moyen du lien de paiement « Demander à mes parents ». En réglant pour un mineur, le
        représentant légal accepte les présentes conditions en son nom et pour le compte du mineur, et autorise
        le traitement de ses données décrit dans la <a href="/confidentialite/">politique de confidentialité</a>.
      </p>
      <p>
        Vous vous engagez à fournir des informations exactes, à garder vos moyens de connexion confidentiels et
        à ne pas partager votre compte. Un compte est personnel : un compte par joueur.
      </p>

      <h2>5. Formules et prix</h2>
      <div className="lg-scroll" tabIndex={0} role="region" aria-label="Tableau, défilement horizontal possible">
        <table>
          <thead>
            <tr>
              <th scope="col">Formule</th>
              <th scope="col">Prix par mois</th>
              <th scope="col">Moovs crédités chaque mois</th>
              <th scope="col">Vestiaire</th>
            </tr>
          </thead>
          <tbody>
            {planIds.map((id) => (
              <tr key={id}>
                <th scope="row">{plans[id].name}</th>
                <td>{formatPrice(plans[id].priceCents)}</td>
                <td>{plans[id].moves}</td>
                <td>{plans[id].lockerAccess ? "Inclus" : "Non inclus"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        Les prix sont indiqués en euros, nets et toutes taxes comprises ({publisher.vat}). Le prix applicable est
        celui affiché au moment de la commande. Des recharges ponctuelles de Moovs peuvent être proposées aux
        abonnés dans l’Espace membre, au prix affiché avant paiement ; elles s’ajoutent à un Abonnement et ne
        le remplacent pas.
      </p>
      <p>
        Nous pouvons modifier nos prix. Pour un Abonnement en cours, tout changement vous est annoncé par e-mail
        au moins trente jours avant son entrée en vigueur ; vous pouvez résilier sans frais avant cette date.
      </p>

      <h2>6. Les Moovs</h2>
      <ul>
        <li>Les Moovs de votre formule sont crédités à la souscription, puis à chaque renouvellement mensuel.</li>
        <li>
          Les Moovs non utilisés sont conservés d’un mois sur l’autre. Après la résiliation, ils restent sur
          votre compte tant qu’il existe, et redeviennent utilisables dès qu’un Abonnement est de nouveau en
          cours.
        </li>
        <li>
          Un Contact débloqué reste attaché à votre compte tant que celui-ci existe et que la personne
          concernée n’a pas demandé son retrait (article 9). Il se consulte dans l’Espace membre, dont l’accès
          suppose un Abonnement en cours.
        </li>
        <li>
          Les Moovs n’ont pas de valeur monétaire : ils ne sont ni remboursables en argent (hors cas prévus aux
          articles 8 et 12), ni cessibles, ni transférables à un autre compte.
        </li>
      </ul>

      <h2>7. Commande, paiement, durée et résiliation</h2>
      <p>
        La commande se fait en ligne : choix de la formule, récapitulatif avec le prix, puis paiement sécurisé
        opéré par notre prestataire Stripe. Nous n’avons jamais accès aux numéros de carte. La souscription est
        confirmée par e-mail.
      </p>
      <p>
        L’Abonnement est conclu pour un mois et se renouvelle automatiquement de mois en mois, au même prix,
        par prélèvement sur le moyen de paiement enregistré. <strong>Il est sans engagement</strong> : vous
        pouvez le résilier à tout moment, en ligne, depuis votre espace membre (rubrique de gestion de
        l’abonnement) ou en écrivant à {mail}. La résiliation prend effet à la fin du mois déjà payé ; aucun
        prélèvement n’a lieu ensuite. À cette date, l’accès à l’Espace membre prend fin. Vos Moovs et vos
        Contacts débloqués sont conservés sur votre compte : vous les retrouvez en souscrivant de nouveau.
      </p>
      <p>
        En cas d’échec d’un prélèvement, l’accès à l’Espace membre peut être suspendu jusqu’à
        régularisation.
      </p>

      <h2>8. Droit de rétractation</h2>
      <p>
        Si vous êtes un consommateur, vous disposez de <strong>quatorze jours</strong> à compter de la
        souscription pour vous rétracter, sans avoir à donner de motif. Il suffit d’écrire à {mail} en indiquant
        l’adresse e-mail du compte et votre souhait de vous rétracter ; vous pouvez utiliser le modèle ci-dessous.
      </p>
      <p>
        Le Service étant accessible dès le paiement, vous demandez expressément, en souscrivant, qu’il commence
        avant la fin de ce délai. En conséquence :
      </p>
      <ul>
        <li>
          si vous vous rétractez <strong>sans avoir utilisé de Moov</strong>, vous êtes remboursé intégralement ;
        </li>
        <li>
          si vous avez <strong>débloqué un ou plusieurs Contacts</strong>, vous reconnaissez que ces
          coordonnées vous ont été fournies immédiatement, à votre demande, et que vous ne pouvez plus vous
          rétracter pour celles-ci (article L. 221-28 du Code de la consommation). Le remboursement est alors
          diminué de la valeur des Moovs utilisés, calculée au prix de votre formule divisé par le nombre de
          Moovs qu’elle comprend.
        </li>
      </ul>
      <p>
        Le remboursement est effectué sur le moyen de paiement utilisé, au plus tard quatorze jours après
        réception de votre demande.
      </p>
      <h3>Modèle de formulaire de rétractation</h3>
      <p>
        « À l’attention de {publisher.person} ({publisher.brand}), {publisher.address}, {publisher.email} : je
        vous notifie par la présente ma rétractation du contrat portant sur l’abonnement {publisher.brand}{" "}
        souscrit le [date], avec l’adresse e-mail [adresse du compte]. Nom : [nom]. Date : [date]. »
      </p>

      <h2>9. Origine et exactitude des coordonnées</h2>
      <p>
        Les Contacts sont constitués à partir d’informations publiquement accessibles (sites officiels des
        clubs, ligues, districts, mairies), relevées puis contrôlées par notre équipe avant leur mise en ligne.
      </p>
      <p>
        Les clubs changent : un entraîneur part, un numéro est réattribué. Nous mettons en œuvre des moyens
        raisonnables pour tenir le Réseau à jour, sans pouvoir garantir qu’une coordonnée est exacte à chaque
        instant. <strong>Si un Contact débloqué n’est plus le bon</strong> (numéro non attribué, adresse en
        erreur, personne qui a quitté le club), signalez-le depuis sa fiche : après vérification, le Moov
        correspondant est recrédité sur votre compte.
      </p>
      <p>
        Toute personne référencée peut demander le retrait de ses coordonnées. Dans ce cas, la fiche est
        retirée du Réseau, y compris des comptes qui l’avaient débloquée, et le Moov correspondant vous est
        recrédité.
      </p>
      <p>Le fait qu’un Contact ne réponde pas à un message n’ouvre pas droit à un recrédit.</p>

      <h2>10. Ce que vous pouvez faire des coordonnées</h2>
      <p>
        Les coordonnées débloquées vous sont communiquées{" "}
        <strong>pour votre seule démarche personnelle de joueur</strong> : présenter votre candidature au club
        concerné. Dès que vous les recevez, vous êtes responsable de l’usage que vous en faites.
      </p>
      <p>Il est interdit :</p>
      <ul>
        <li>de les revendre, les céder, les publier ou les partager, y compris sur les réseaux sociaux ou dans un groupe ;</li>
        <li>de les utiliser pour de la prospection commerciale, de la publicité ou tout autre but que votre candidature ;</li>
        <li>d’envoyer des messages en masse ou automatisés ;</li>
        <li>de relancer une personne qui vous a répondu non ou vous a demandé de ne plus la contacter ;</li>
        <li>d’adresser des messages insultants, menaçants ou trompeurs, ou de vous faire passer pour un autre ;</li>
        <li>
          d’extraire tout ou partie du Réseau, manuellement ou par un outil automatisé, de contourner les
          limites techniques du Service ou d’en constituer une copie.
        </li>
      </ul>
      <p>
        Nous vous recommandons un message court, poli et personnel, et une seule relance. Les personnes
        contactées sont le plus souvent des bénévoles.
      </p>

      <h2>11. Suspension et fermeture d’un compte</h2>
      <p>
        En cas de manquement aux articles 4 ou 10, de fraude ou de contestation abusive d’un paiement, nous
        pouvons suspendre le compte, puis le fermer si le manquement est grave ou répété, après vous en avoir
        informé par e-mail sauf urgence. La fermeture pour manquement grave ne donne lieu à aucun remboursement
        des Moovs restants.
      </p>
      <p>
        Vous pouvez demander la fermeture de votre compte à tout moment en écrivant à {mail}. Les Moovs non
        utilisés sont alors perdus.
      </p>

      <h2>12. Garanties légales</h2>
      <p>
        Le Service est un service numérique fourni de manière continue. Le consommateur bénéficie de la
        garantie légale de conformité pendant toute la durée de l’Abonnement (articles L. 224-25-12 et suivants
        du Code de la consommation) : en cas de défaut de conformité, il peut demander la mise en conformité du
        Service sans frais et dans un délai raisonnable ou, à défaut, une réduction du prix ou la fin du
        contrat avec remboursement. Il bénéficie également de la garantie des vices cachés (articles 1641 et
        suivants du Code civil). Pour faire valoir ces garanties : {mail}.
      </p>

      <h2>13. Disponibilité et responsabilité</h2>
      <p>
        Nous faisons nos meilleurs efforts pour que le Service soit accessible en permanence, sans le garantir :
        des interruptions peuvent survenir pour maintenance ou pour des raisons indépendantes de notre volonté.
      </p>
      <p>
        Nous sommes tenus d’une obligation de moyens. Nous ne sommes pas responsables des décisions des clubs,
        de l’absence de réponse d’un Contact, du contenu de vos échanges, ni de l’usage que vous faites des
        coordonnées. Rien dans les présentes conditions ne limite les droits que la loi reconnaît aux
        consommateurs, ni notre responsabilité en cas de faute lourde, de dol ou de dommage corporel.
      </p>

      <h2>14. Propriété intellectuelle</h2>
      <p>
        Le site, sa marque, ses textes, son identité visuelle, son logiciel et la base de données du Réseau nous
        appartiennent ou sont utilisés avec autorisation. L’Abonnement vous donne un droit d’accès personnel et
        non transférable, pour la durée du contrat. Les noms et blasons des clubs appartiennent à leurs
        titulaires et ne sont reproduits que pour désigner le club concerné.
      </p>
      <p>
        Vous restez propriétaire des contenus que vous ajoutez (photo, description, statistiques) et nous
        autorisez à les afficher dans votre espace et sur votre carte joueur pour fournir le Service.
      </p>

      <h2>15. Données personnelles</h2>
      <p>
        Le traitement de vos données est décrit dans la <a href="/confidentialite/">politique de confidentialité</a>.
        Les personnes dont les coordonnées figurent dans le Réseau trouvent leurs droits sur la page{" "}
        <a href="/personnes-referencees/">Vous êtes référencé ?</a>
      </p>

      <h2>16. Réclamation et médiation</h2>
      <p>
        Pour toute réclamation, écrivez d’abord à {mail} : nous répondons sous sept jours ouvrés.
      </p>
      <p>
        Si le désaccord persiste, le consommateur peut recourir gratuitement à un médiateur de la consommation
        (articles L. 611-1 et suivants du Code de la consommation), après nous avoir adressé une réclamation
        écrite restée sans solution. Le nom et les coordonnées du médiateur dont relève {publisher.brand} sont
        communiqués sur simple demande à {mail} et seront indiqués ici dès la finalisation de notre adhésion.
      </p>

      <h2>17. Modification des conditions</h2>
      <p>
        Nous pouvons faire évoluer ces conditions. La version applicable est celle en ligne à la date de votre
        commande. Pour un Abonnement en cours, toute modification importante vous est annoncée par e-mail au
        moins trente jours à l’avance ; vous pouvez résilier sans frais si vous la refusez.
      </p>

      <h2>18. Droit applicable et litiges</h2>
      <p>
        Les présentes conditions sont soumises au droit français. À défaut d’accord amiable, le litige est porté
        devant les tribunaux compétents selon les règles légales ; le consommateur peut saisir, à son choix, la
        juridiction du lieu où il demeurait au moment de la conclusion du contrat. Le consommateur résidant dans
        un autre État conserve la protection des règles impératives de son pays de résidence.
      </p>
    </LegalPage>
  );
}
