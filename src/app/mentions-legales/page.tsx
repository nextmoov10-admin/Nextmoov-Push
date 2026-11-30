import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";
import { publisher } from "@/lib/legal";
import { publicRobots } from "@/lib/site";
import "../landing.css";
import "../legal.css";

export const metadata: Metadata = {
  title: "Mentions légales | NextMoov",
  description: "Éditeur, hébergeur et contact du site NextMoov.",
  alternates: { canonical: "/mentions-legales/" },
  robots: publicRobots,
};

export default function Page() {
  return (
    <LegalPage title="Mentions légales">
      <h2>Éditeur du site</h2>
      <dl>
        <div>
          <dt>Éditeur</dt>
          <dd>
            {publisher.person}, {publisher.status}
          </dd>
        </div>
        <div>
          <dt>Nom commercial</dt>
          <dd>{publisher.tradeName}</dd>
        </div>
        <div>
          <dt>Marque exploitée</dt>
          <dd>{publisher.brand}</dd>
        </div>
        <div>
          <dt>Adresse</dt>
          <dd>{publisher.address}</dd>
        </div>
        <div>
          <dt>Immatriculation</dt>
          <dd>
            {publisher.rcs}
            <br />
            SIRET {publisher.siret}
          </dd>
        </div>
        <div>
          <dt>TVA</dt>
          <dd>{publisher.vat}</dd>
        </div>
        <div>
          <dt>Contact</dt>
          <dd>
            <a href={`mailto:${publisher.email}`}>{publisher.email}</a>
          </dd>
        </div>
        <div>
          <dt>Directeur de la publication</dt>
          <dd>{publisher.person}</dd>
        </div>
      </dl>

      <h2>Hébergement</h2>
      <dl>
        <div>
          <dt>Site et application</dt>
          <dd>
            Hostinger Operations, UAB, Švitrigailos g. 34, 03230 Vilnius, Lituanie —{" "}
            <a href="https://www.hostinger.com/fr" rel="noopener noreferrer">
              hostinger.com
            </a>
            . Serveur situé en France.
          </dd>
        </div>
        <div>
          <dt>Base de données et comptes</dt>
          <dd>
            Supabase, Inc., 970 Toa Payoh North #07-04, Singapour 318992 —{" "}
            <a href="https://supabase.com" rel="noopener noreferrer">
              supabase.com
            </a>
            . Données hébergées en France (Paris).
          </dd>
        </div>
        <div>
          <dt>Paiement</dt>
          <dd>
            Stripe Payments Europe, Ltd., 1 Grand Canal Street Lower, Grand Canal Dock, Dublin, Irlande —{" "}
            <a href="https://stripe.com/fr" rel="noopener noreferrer">
              stripe.com
            </a>
          </dd>
        </div>
      </dl>

      <h2>Ce qu’est {publisher.brand}</h2>
      <p>
        {publisher.brand} est un annuaire en ligne de coordonnées professionnelles de clubs de football
        (entraîneurs, recruteurs, responsables de catégories, dirigeants), constitué à partir d’informations
        publiquement accessibles. Il permet à un joueur de trouver à qui s’adresser dans un club et de le
        contacter lui-même.
      </p>
      <p>
        {publisher.brand} <strong>n’est lié à aucun des clubs, ligues, districts ou fédérations cités</strong>. Les
        noms et blasons des clubs appartiennent à leurs titulaires respectifs et ne sont reproduits que pour
        désigner le club concerné. {publisher.brand} n’exerce pas l’activité d’agent sportif : il ne met pas en
        relation les parties à un contrat, ne négocie rien et ne perçoit aucune rémunération liée à un essai, une
        licence ou une signature.
      </p>

      <h2>Propriété intellectuelle</h2>
      <p>
        La structure du site, ses textes, son identité visuelle, son logiciel et la base de données qu’il
        constitue sont protégés par le droit d’auteur et par le droit du producteur de bases de données. Toute
        extraction ou réutilisation, totale ou d’une partie substantielle de la base, par quelque moyen que ce
        soit, est interdite sans accord écrit préalable.
      </p>

      <h2>Signaler un contenu, demander un retrait</h2>
      <p>
        Vous êtes cité sur {publisher.brand} et souhaitez corriger ou retirer vos coordonnées ? Écrivez à{" "}
        <a href={`mailto:${publisher.email}`}>{publisher.email}</a> : la demande est traitée sans justification à
        fournir. Le détail figure sur la page <a href="/personnes-referencees/">Vous êtes référencé ?</a>
      </p>

      <h2>Autres documents</h2>
      <ul>
        <li>
          <a href="/conditions/">Conditions générales d’utilisation et de vente</a>
        </li>
        <li>
          <a href="/confidentialite/">Politique de confidentialité</a>
        </li>
      </ul>
    </LegalPage>
  );
}
