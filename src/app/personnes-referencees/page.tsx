import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";
import { RemovalForm } from "@/components/removal-form";
import { publisher } from "@/lib/legal";
import { publicRobots } from "@/lib/site";
import "../landing.css";
import "../legal.css";

export const metadata: Metadata = {
  title: "Vous êtes référencé sur NextMoov ? Vos droits | NextMoov",
  description:
    "Entraîneur, recruteur ou dirigeant de club : d’où viennent vos coordonnées, à quoi elles servent, comment les corriger ou les faire retirer.",
  alternates: { canonical: "/personnes-referencees/" },
  robots: publicRobots,
};

export default function Page() {
  const mail = <a href={`mailto:${publisher.email}?subject=Retrait%20de%20mes%20coordonn%C3%A9es`}>{publisher.email}</a>;
  return (
    <LegalPage
      title="Vous êtes référencé sur NextMoov ?"
      intro={
        <p>
          Vous êtes entraîneur, recruteur, responsable de catégorie ou dirigeant d’un club, et vos coordonnées
          professionnelles figurent sur {publisher.brand}. Cette page vous dit d’où elles viennent, à quoi elles
          servent, et comment les faire corriger ou retirer. <strong>Le <a href="#retrait">formulaire de
          retrait</a> ou un simple e-mail à {mail} suffit, sans justification.</strong>
        </p>
      }
    >
      <h2>1. Qui traite vos données</h2>
      <p>
        Le responsable du traitement est {publisher.person}, {publisher.status}, exerçant sous le nom commercial{" "}
        {publisher.tradeName}, {publisher.address} (SIRET {publisher.siret}). Contact : {mail}.
      </p>

      <h2>2. Quelles données, et d’où elles viennent</h2>
      <p>Nous ne référençons que des informations liées à votre fonction dans le club :</p>
      <ul>
        <li>votre nom et votre prénom ;</li>
        <li>votre fonction (par exemple entraîneur U17, responsable des jeunes, recruteur) et le club concerné ;</li>
        <li>l’adresse e-mail ou le numéro de téléphone publiés pour vous joindre dans cette fonction.</li>
      </ul>
      <p>
        Ces informations proviennent <strong>exclusivement de pages publiquement accessibles</strong> : site
        officiel du club, sites des ligues et des districts, sites de mairies, annuaires associatifs publics.
        Pour chaque coordonnée, nous conservons l’adresse de la page où elle a été relevée et la date du relevé.
        Vous pouvez nous demander cette source à tout moment.
      </p>
      <p>Ce que nous ne faisons pas :</p>
      <ul>
        <li>aucune collecte sur les réseaux sociaux ni derrière un compte, un mot de passe ou une protection technique ;</li>
        <li>aucune adresse « devinée » ou reconstituée ;</li>
        <li>aucune collecte sur une page dont le fichier <em>robots.txt</em> interdit la lecture ;</li>
        <li>aucune donnée sur votre vie privée, et aucune donnée sensible.</li>
      </ul>
      <p>
        Notre robot de lecture s’identifie sous le nom <strong>NextMoveBot</strong>. Chaque coordonnée est
        contrôlée par un membre de l’équipe avant d’être mise en ligne.
      </p>

      <h2>3. À quoi servent ces données</h2>
      <p>
        Elles permettent à un joueur de football qui cherche un club de savoir à qui adresser sa candidature et
        de vous écrire ou de vous appeler directement, comme il pourrait le faire en consultant le site de votre
        club.
      </p>
      <p>
        Vos coordonnées ne sont pas affichées publiquement : seuls votre fonction et votre club sont visibles.
        Un joueur abonné doit débloquer votre fiche, une à une, pour voir vos coordonnées. Nos conditions lui
        interdisent de les revendre, de les diffuser, de s’en servir pour de la prospection commerciale ou de
        vous solliciter de façon répétée après un refus. Un abus signalé entraîne la suspension de son compte.
      </p>

      <h2>4. Sur quelle base légale</h2>
      <p>
        Le traitement repose sur l’<strong>intérêt légitime</strong> (article 6.1.f du RGPD) : celui des joueurs
        de pouvoir candidater auprès des clubs, et le nôtre de leur fournir cet annuaire. Nous avons limité le
        traitement pour qu’il ne porte pas atteinte à vos droits : données strictement professionnelles et déjà
        publiées, source conservée, accès un par un, usage encadré, retrait sur simple demande.
      </p>

      <h2>5. Combien de temps</h2>
      <p>
        Une coordonnée reste référencée tant qu’elle est publiée à sa source. Nos relevés sont renouvelés
        régulièrement : une coordonnée qui n’apparaît plus sur sa page d’origine est contrôlée, puis retirée.
        Après un retrait à votre demande, nous conservons uniquement de quoi ne pas vous référencer à nouveau.
      </p>

      <h2>6. Qui y a accès</h2>
      <ul>
        <li>l’équipe de {publisher.brand}, pour la vérification ;</li>
        <li>les joueurs abonnés qui ont débloqué votre fiche ;</li>
        <li>
          nos prestataires techniques, qui agissent sur nos instructions : Hostinger (hébergement, serveur en
          France) et Supabase (base de données).
        </li>
      </ul>
      <p>Vos coordonnées ne sont ni vendues en fichier, ni louées, ni transmises à des annonceurs.</p>

      <h2>7. Vos droits</h2>
      <p>Vous pouvez à tout moment, gratuitement :</p>
      <ul>
        <li>
          <strong>vous opposer</strong> au traitement et obtenir le <strong>retrait</strong> de vos coordonnées,
          sans avoir à vous justifier ;
        </li>
        <li>les faire <strong>corriger</strong> ou mettre à jour ;</li>
        <li>
          obtenir une <strong>copie</strong> des données qui vous concernent, leur source et la date du relevé ;
        </li>
        <li>demander la limitation du traitement.</li>
      </ul>
      <p>
        Utilisez le formulaire ci-dessous, ou écrivez à {mail} en indiquant votre nom et votre club. Nous
        retirons la fiche dès que la demande est contrôlée, et au plus tard dans le délai d’un mois prévu par le
        RGPD. Une fois retirée, votre coordonnée n’est plus conservée : nous n’en gardons qu’une empreinte
        chiffrée, qui empêche notre robot de la relever à nouveau. Les joueurs qui avaient débloqué votre fiche
        n’y ont plus accès dans leur espace.
      </p>
      <h3 id="retrait">Demander le retrait de mes coordonnées</h3>
      <RemovalForm email={publisher.email} />
      <p>
        Si vous estimez que vos droits ne sont pas respectés, vous pouvez saisir la CNIL :{" "}
        <a href="https://www.cnil.fr/fr/plaintes" rel="noopener noreferrer">
          cnil.fr/fr/plaintes
        </a>
        .
      </p>

      <h2>8. Vous représentez un club</h2>
      <p>
        Un club peut nous demander de corriger sa fiche, de remplacer une coordonnée personnelle par une adresse
        générique de recrutement, ou de retirer l’ensemble de ses contacts. La demande se fait à la même adresse :{" "}
        {mail}.
      </p>
    </LegalPage>
  );
}
