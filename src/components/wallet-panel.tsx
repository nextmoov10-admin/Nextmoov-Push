"use client";

import { useEffect, useRef, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { ArrowRight, ArrowUpRight, Check, Plus, X } from "lucide-react";
import {
  currentPlan,
  useBilling,
  type Account,
  type PaymentPhase,
  type PurchaseType,
} from "@/lib/account";
import { formatPrice, plans } from "@/lib/plans";
import { BillingError, PackStrip, SubscriptionStatus } from "./plans-panel";

const shortDate = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "short",
  timeZone: "Europe/Paris",
});

type Demo = {
  credits: number;
  ledger: { id: string; label: string; amount: number }[];
  onTopUp: () => void;
};

export function WalletPanel({
  user,
  account,
  failed,
  loading,
  refresh,
  missing,
  onPlans,
  demo,
}: {
  user: User | null;
  account: Account | null;
  failed: boolean;
  loading: boolean;
  refresh: () => Promise<Account | null>;
  missing?: number;
  onPlans: () => void;
  demo: Demo;
}) {
  const billing = useBilling(user, account);
  const userId = user?.id;
  // A late webhook shows up here without reloading the page.
  useEffect(() => {
    if (userId) void refresh();
  }, [userId, refresh]);

  // Until the session is known, this may be a signed-in player: nothing local shows.
  if (!user && !loading) return <DemoWallet demo={demo} billing={billing} onPlans={onPlans} />;

  return (
    <div className="nm-wallet">
      <span className="eyebrow">MON PORTEFEUILLE</span>
      <h2>Mes Moves.</h2>
      <div className="nm-wallet-hero wallet-hero">
        {account ? (
          <p>
            <strong>{account.balance}</strong>
            <span>Moves disponibles</span>
          </p>
        ) : failed ? (
          <div className="wallet-unavailable">
            <p>Solde indisponible</p>
            <button className="text-button" onClick={() => void refresh()}>
              Réessayer <ArrowRight size={15} />
            </button>
          </div>
        ) : (
          <p>
            <strong>—</strong>
            <span>Moves disponibles</span>
          </p>
        )}
        <img src="/images/vente/moves.webp" width={900} height={602} alt="" aria-hidden="true" />
      </div>
      {missing !== undefined && (
        <p className="nm-wallet-missing" role="status">
          Il te manque {missing} Move{missing > 1 ? "s" : ""}.
        </p>
      )}
      <SubscriptionStatus account={account} billing={billing} />
      <PackStrip billing={billing} disabled={!user} />
      <BillingError billing={billing} />
      {account && !currentPlan(account) && <PlansNudge onPlans={onPlans} />}
      {account && (
        <section className="nm-ledger" aria-labelledby="wallet-moves-title">
          <h3 id="wallet-moves-title">Derniers mouvements</h3>
          {account.ledger.length ? (
            <ul>
              {account.ledger.map((entry, i) => (
                <li key={`${entry.created_at}-${i}`}>
                  <span>
                    {entry.label}
                    <small>{shortDate.format(new Date(entry.created_at))}</small>
                  </span>
                  <strong className={entry.amount > 0 ? "is-credit" : ""}>
                    {entry.amount > 0 ? "+" : ""}
                    {entry.amount}
                  </strong>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">Aucun mouvement pour le moment.</p>
          )}
        </section>
      )}
    </div>
  );
}

/** A subscription is the cheaper Move: said once, under the top-ups. */
function PlansNudge({ onPlans }: { onPlans: () => void }) {
  return (
    <div className="nm-nudge">
      <p>
        <strong>Le Move revient moins cher avec un abonnement.</strong>
        Dès {formatPrice(plans.starter.priceCents)} par mois pour {plans.starter.moves} Moves.
      </p>
      <button className="button secondary" onClick={onPlans}>
        Voir les offres <ArrowRight size={15} aria-hidden="true" />
      </button>
    </div>
  );
}

/** The visitor's local demo. Buying a real pack asks for an account first. */
function DemoWallet({
  demo,
  billing,
  onPlans,
}: {
  demo: Demo;
  billing: ReturnType<typeof useBilling>;
  onPlans: () => void;
}) {
  return (
    <div className="nm-wallet">
      <span className="eyebrow">TON PORTEFEUILLE DE DÉMONSTRATION</span>
      <h2>Mes Moves.</h2>
      <div className="nm-wallet-hero">
        <p>
          <strong>{demo.credits}</strong>
          <span>Moves fictifs disponibles</span>
        </p>
        <img src="/images/vente/moves.webp" width={900} height={602} alt="" aria-hidden="true" />
      </div>
      <button className="button primary full" onClick={demo.onTopUp}>
        <Plus size={18} />
        Ajouter 50 Moves de démonstration
      </button>
      <p className="nm-wallet-note">Solde fictif. Les recharges sont gratuites dans cet aperçu.</p>
      <PackStrip billing={billing} />
      <PlansNudge onPlans={onPlans} />
      <section className="nm-ledger" aria-labelledby="wallet-moves-title">
        <h3 id="wallet-moves-title">Derniers mouvements</h3>
        {demo.ledger.length ? (
          <ul>
            {demo.ledger.slice(0, 6).map((t) => (
              <li key={t.id}>
                <span>{t.label}</span>
                <strong className={t.amount > 0 ? "is-credit" : ""}>
                  {t.amount > 0 ? "+" : ""}
                  {t.amount}
                </strong>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">Tes premiers mouvements apparaîtront ici.</p>
        )}
      </section>
    </div>
  );
}

const spendCopy: Record<
  PurchaseType,
  { eyebrow: string; action: string; gives: string; terms: string }
> = {
  contact: {
    eyebrow: "DÉBLOQUER CE CONTACT",
    action: "Débloquer",
    gives: "Coordonnées révélées et conservées",
    terms: "Contact non exclusif. Réponse non garantie.",
  },
  application: {
    eyebrow: "CANDIDATER",
    action: "Candidater",
    gives: "Candidature suivie dans tes démarches",
    terms:
      "Moves non remboursés en cas de non-sélection. Restitués si l’organisateur annule.",
  },
};

export function SpendConfirm({
  item,
  title,
  cost,
  balance,
  onConfirm,
  onCancel,
}: {
  item: PurchaseType;
  title: string;
  cost: number;
  balance: number | null;
  /** False when the server could not answer. */
  onConfirm: () => Promise<boolean>;
  onCancel: () => void;
}) {
  const copy = spendCopy[item];
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  // State lags behind a fast double click: the ref is what stops the second one.
  const sending = useRef(false);
  const confirm = async () => {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setError(false);
    const done = await onConfirm();
    if (done) return;
    sending.current = false;
    setBusy(false);
    setError(true);
  };
  return (
    <div className="spend-confirm">
      <span className="eyebrow">{copy.eyebrow}</span>
      <h2>{title}</h2>
      <div className="spend-sum">
        <p className="spend-cost">
          <strong>{cost}</strong>
          <span>{cost > 1 ? "Moves" : "Move"}</span>
        </p>
        {balance !== null && (
          <dl>
            <div>
              <dt>Solde</dt>
              <dd>{balance}</dd>
            </div>
            <div>
              <dt>Après</dt>
              <dd>{balance - cost}</dd>
            </div>
          </dl>
        )}
      </div>
      <p className="spend-gives">
        <Check size={16} />
        {copy.gives}
      </p>
      <p className="spend-terms">{copy.terms}</p>
      {error && (
        <p className="billing-error" role="alert">
          Action non confirmée. Réessaie, tu ne seras pas débité deux fois.
        </p>
      )}
      <div className="spend-actions">
        <button className="button secondary" disabled={busy} onClick={onCancel}>
          Annuler
        </button>
        <button className="button primary" disabled={busy} onClick={confirm}>
          {busy ? "Un instant…" : copy.action}
          <ArrowUpRight size={17} />
        </button>
      </div>
    </div>
  );
}

/** Band under the top bar: the way back from a payment, then a refused card. */
export function BillingNotice({
  phase,
  account,
  user,
  onRefresh,
  onDismiss,
}: {
  phase: PaymentPhase | null;
  account: Account | null;
  user: User | null;
  onRefresh: () => void;
  onDismiss: () => void;
}) {
  const billing = useBilling(user, account);
  const late = account?.status === "past_due";
  if (!phase && !late) return null;
  const message =
    phase === "waiting"
      ? "Confirmation du paiement…"
      : phase === "confirmed"
        ? `Paiement confirmé · ${account?.balance ?? "—"} Moves`
        : phase === "pending"
          ? "Paiement en cours de confirmation. Ton solde se mettra à jour."
          : phase === "cancelled"
            ? "Paiement annulé."
            : phase === "signed-out"
              ? "Paiement en cours de confirmation. Connecte-toi pour voir ton solde."
              : "Paiement refusé. Change de carte, ton accès reste ouvert.";
  return (
    <div className={`billing-notice is-${phase ?? "late"}`} role="status">
      <i aria-hidden="true" />
      <p>{message}</p>
      {phase === "signed-out" && (
        <a className="billing-notice-action" href="/connexion/">
          Connexion <ArrowUpRight size={15} />
        </a>
      )}
      {!phase && (
        <button
          className="billing-notice-action"
          disabled={billing.busy !== null}
          onClick={billing.portal}
        >
          {billing.busy ? "Un instant…" : "Changer de carte"}{" "}
          <ArrowUpRight size={15} />
        </button>
      )}
      {phase === "pending" && (
        <button className="billing-notice-action" onClick={onRefresh}>
          Actualiser
        </button>
      )}
      {phase && phase !== "waiting" && (
        <button
          className="billing-notice-close"
          aria-label="Fermer le message"
          onClick={onDismiss}
        >
          <X size={16} />
        </button>
      )}
      <BillingError billing={billing} />
    </div>
  );
}
