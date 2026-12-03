"use client";

import { useEffect } from "react";
import type { User } from "@supabase/supabase-js";
import { ArrowRight, ArrowUpRight, Check, Minus } from "lucide-react";
import { MoveCoin } from "./move-coin";
import {
  currentPlan,
  formatDate,
  useBilling,
  type Account,
} from "@/lib/account";
import {
  CONTACT_MOVES,
  formatPrice,
  bestPack,
  packs,
  planCopy,
  planIncluded,
  plans,
  type PackId,
  type PlanId,
} from "@/lib/plans";

type Billing = ReturnType<typeof useBilling>;

const planIds = Object.keys(plans) as PlanId[];
const packIds = Object.keys(packs) as PackId[];

export function PackStrip({
  billing,
  disabled = false,
}: {
  billing: Billing;
  /** Session still unknown: a signed-in player must not be sent to the login page. */
  disabled?: boolean;
}) {
  return (
    <section className="nm-packs" aria-labelledby="pack-strip-title">
      <div className="nm-packs-head">
        <h3 id="pack-strip-title">Recharger des Moovs</h3>
        <span>Sans abonnement · jusqu’à {packs[bestPack].bonus} Moovs offerts</span>
      </div>
      <div className="nm-pack-list">
        {packIds.map((id) => {
          const { moves, bonus, priceCents } = packs[id];
          return (
            <button
              key={id}
              className={id === bestPack ? "nm-pack is-best" : "nm-pack"}
              aria-label={`Acheter ${moves} Moovs pour ${formatPrice(priceCents)}${bonus ? `, dont ${bonus} offerts` : ""}`}
              disabled={disabled || billing.busy !== null}
              onClick={() => billing.buy(id)}
            >
              <MoveCoin size={30} />
              <span className="nm-pack-what">
                <strong>{moves} Moovs</strong>
                <small className={bonus ? "is-bonus" : ""}>
                  {bonus ? `dont ${bonus} offerts` : "1 Moov = 1 contact"}
                </small>
              </span>
              <span className="nm-pack-price">
                {billing.busy === id ? "Un instant…" : formatPrice(priceCents)}
              </span>
              {id === bestPack && <em>Top offre</em>}
            </button>
          );
        })}
      </div>
    </section>
  );
}

export function BillingError({ billing }: { billing: Billing }) {
  return billing.error ? (
    <p className="billing-error" role="alert">
      {billing.error}
    </p>
  ) : null;
}

/** What is running now and how to change it. Nothing for the free offer. */
export function SubscriptionStatus({
  account,
  billing,
}: {
  account: Account | null;
  billing: Billing;
}) {
  const plan = currentPlan(account);
  if (!plan || !account) return null;
  const late = account.status === "past_due";
  const end = account.currentPeriodEnd && formatDate(account.currentPeriodEnd);
  return (
    <div className={`nm-sub ${late ? "is-late" : ""}`}>
      <i aria-hidden="true" />
      <div>
        <small>Ton abonnement</small>
        <strong>{plans[plan].name}</strong>
        <p>
          {late
            ? "Paiement refusé. Change de carte, ton accès reste ouvert."
            : end &&
              (account.cancelAtPeriodEnd
                ? `Fin le ${end}`
                : `Prochain prélèvement le ${end}`)}
        </p>
      </div>
      <button
        className={`button ${late ? "primary" : "secondary"}`}
        disabled={billing.busy !== null}
        onClick={billing.portal}
      >
        {billing.busy === "portal"
          ? "Un instant…"
          : late
            ? "Changer de carte"
            : "Gérer mon abonnement"}
        <ArrowUpRight size={16} />
      </button>
    </div>
  );
}

export function PlansPanel({
  user,
  account,
  loading,
  refresh,
  onWallet,
  packs = true,
}: {
  user: User | null;
  account: Account | null;
  loading: boolean;
  refresh: () => Promise<Account | null>;
  onWallet: () => void;
  /** False at the door of the member area, where only a subscription can be taken. */
  packs?: boolean;
}) {
  const billing = useBilling(user, account);
  const userId = user?.id;
  useEffect(() => {
    if (userId) void refresh();
  }, [userId, refresh]);

  const plan = currentPlan(account);
  // A failed account read must not present the player as being on the free offer.
  const known = Boolean(user) && Boolean(account);
  const off = loading || billing.busy !== null;

  return (
    <div className="nm-offers">
      <header className="nm-offers-head">
        <h2>{plan ? "Ton offre." : "Choisis ton offre."}</h2>
        <p>Sans engagement. Tu arrêtes quand tu veux, tes Moovs restent acquis.</p>
      </header>
      <SubscriptionStatus account={account} billing={billing} />
      <div className="nm-plans">
        {planIds.map((id) => {
          const offer = plans[id];
          const current = plan === id;
          const advised = id === "medium";
          return (
            <article
              key={id}
              className={`nm-plan ${advised ? "is-advised" : ""} ${current ? "is-current" : ""}`}
              aria-label={`Offre ${offer.name}`}
            >
              <header>
                <h3>{offer.name}</h3>
                {current ? (
                  <span className="nm-plan-current">Ton offre</span>
                ) : (
                  advised && <span className="nm-plan-advised">Recommandé</span>
                )}
              </header>
              <p className="nm-plan-copy">{planCopy[id]}</p>
              <p className="nm-plan-price">
                {formatPrice(offer.priceCents)} <small>/ mois</small>
              </p>
              <div className="nm-plan-moves">
                <MoveCoin size={22} />
                <p>
                  <strong>{Math.floor(offer.moves / CONTACT_MOVES)} contacts</strong>
                  <small>chaque mois</small>
                </p>
                <span>{offer.moves} Moovs</span>
              </div>
              <ul>
                <li>
                  <Check size={16} aria-hidden="true" />
                  Moovs conservés d’un mois à l’autre
                </li>
                <li>
                  <Check size={16} aria-hidden="true" />
                  Moov rendu si un contact ne répond plus
                </li>
                <li className={offer.lockerAccess ? "" : "is-off"}>
                  {offer.lockerAccess ? (
                    <Check size={16} aria-hidden="true" />
                  ) : (
                    <Minus size={16} aria-hidden="true" />
                  )}
                  {offer.lockerAccess ? "Le Vestiaire : message, CV, jour de l’essai" : "Sans le Vestiaire"}
                </li>
                {planIncluded.map((item) => (
                  <li key={item}>
                    <Check size={16} aria-hidden="true" />
                    {item}
                  </li>
                ))}
              </ul>
              {current ? (
                <p className="nm-plan-running">
                  <Check size={16} aria-hidden="true" />
                  Offre en cours
                </p>
              ) : (
                <button
                  className={`button ${advised ? "primary" : "secondary"} nm-plan-cta`}
                  disabled={off}
                  onClick={() => (plan ? billing.portal() : billing.buy(id))}
                >
                  {billing.busy === id
                    ? "Un instant…"
                    : plan
                      ? "Changer d’offre"
                      : `Choisir ${offer.name}`}
                  <ArrowRight size={16} aria-hidden="true" />
                </button>
              )}
            </article>
          );
        })}
      </div>
      <BillingError billing={billing} />
      {/* Recharges come on top of a subscription: the door of the member area shows none. */}
      {packs && <PackStrip billing={billing} disabled={loading} />}
    </div>
  );
}
