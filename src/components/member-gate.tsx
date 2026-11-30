"use client";

import type { User } from "@supabase/supabase-js";
import { ArrowRight, Lock } from "lucide-react";
import type { Account, PaymentPhase } from "@/lib/account";
import { getSupabase } from "@/lib/supabase";
import { OfferIntent } from "./offer-intent";
import { PlansPanel } from "./plans-panel";
import { BillingNotice } from "./wallet-panel";

/**
 * The door of the member area: open to subscribers only. A visitor is shown the way in;
 * a signed-in player without a subscription chooses one here and nothing else.
 */
export function MemberGate({
  user,
  account,
  loading,
  refresh,
  payment,
}: {
  user: User | null;
  account: Account | null;
  loading: boolean;
  refresh: () => Promise<Account | null>;
  payment: { phase: PaymentPhase | null; dismiss: () => void };
}) {
  return (
    <div className="member-gate">
      {/* The screens of the member area name their own tab; the door has none of them behind it. */}
      <title>Espace membre — NextMoov</title>
      <header className="member-gate-top">
        <a href="/" aria-label="NextMoov, retour à l’accueil">
          <img src="/images/brand-nextmoov.webp" alt="" width={140} height={45} />
        </a>
        {user ? (
          <button
            className="text-button"
            onClick={() => void getSupabase()?.auth.signOut().then(() => window.location.assign("/"))}
          >
            Se déconnecter
          </button>
        ) : (
          <a className="text-button" href="/connexion/">
            Me connecter
          </a>
        )}
      </header>
      <main id="main-content" className="member-gate-main">
        <span className="member-gate-badge" aria-hidden="true">
          <Lock size={22} />
        </span>
        {user ? (
          <>
            <h1>Il ne manque que ton abonnement.</h1>
            <p className="member-gate-lead">
              L’espace membre est réservé aux abonnés. Choisis ton offre : tu entres dans le Réseau dès que le paiement est confirmé.
            </p>
            <OfferIntent user={user} account={account} />
            <BillingNotice phase={payment.phase} account={account} onDismiss={payment.dismiss} onRefresh={() => void refresh()} user={user} />
            <PlansPanel user={user} account={account} loading={loading} refresh={refresh} onWallet={() => {}} packs={false} />
          </>
        ) : (
          <>
            <h1>L’espace membre est réservé aux abonnés.</h1>
            <p className="member-gate-lead">
              Cherche ton club et vois qui contacter, sans compte. L’abonnement t’ouvre ensuite le Réseau, les opportunités et tes démarches.
            </p>
            <div className="member-gate-actions">
              <a className="button primary" href="/decouvrir/">
                Trouver mon club <ArrowRight size={17} aria-hidden="true" />
              </a>
              <a className="button secondary" href="/#tarifs">
                Voir les offres
              </a>
            </div>
            <p className="member-gate-note">
              Déjà abonné ? <a href="/connexion/">Connecte-toi</a>.
            </p>
          </>
        )}
      </main>
    </div>
  );
}
