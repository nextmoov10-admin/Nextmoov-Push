"use client";

import { useEffect } from "react";
import type { User } from "@supabase/supabase-js";
import { ArrowUpRight, Check, Coins, Minus } from "lucide-react";
import {
  currentPlan,
  formatDate,
  useBilling,
  type Account,
} from "@/lib/account";
import {
  formatPrice,
  bestPack,
  packs,
  plans,
  type PackId,
  type PlanId,
} from "@/lib/plans";

type Billing = ReturnType<typeof useBilling>;

const planIds = Object.keys(plans) as PlanId[];
const packIds = Object.keys(packs) as PackId[];
const biggestPack = Math.max(...packIds.map((id) => packs[id].moves));

export function PackStrip({
  billing,
  disabled = false,
}: {
  billing: Billing;
  /** Session still unknown: a signed-in player must not be sent to the login page. */
  disabled?: boolean;
}) {
  return (
    <section className="pack-strip" aria-labelledby="pack-strip-title">
      <div className="pack-strip-head">
        <h3 id="pack-strip-title">Recharger</h3>
        <span>Jusqu’à {packs[bestPack].bonus} Moves offerts</span>
      </div>
      <div className="pack-tiles">
        {packIds.map((id) => {
          const { moves, bonus, priceCents } = packs[id];
          return (
            <button
              key={id}
              className={id === bestPack ? "pack-tile is-best" : "pack-tile"}
              aria-label={`Acheter ${moves} Moves pour ${formatPrice(priceCents)}${bonus ? `, dont ${bonus} offerts` : ""}`}
              disabled={disabled || billing.busy !== null}
              onClick={() => billing.buy(id)}
              style={{ "--fill": `${(moves / biggestPack) * 100}%` } as React.CSSProperties}
            >
              <Coins size={18} aria-hidden="true" />
              {id === bestPack && <em className="pack-best">Top offre</em>}
              <strong>+{moves}</strong>
              <small className={bonus ? "pack-bonus" : "pack-bonus is-empty"}>
                {bonus ? `+${bonus} offerts` : "Moves"}
              </small>
              <span>{billing.busy === id ? "Un instant…" : formatPrice(priceCents)}</span>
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
    <div className={`subscription-status ${late ? "is-late" : ""}`}>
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
}: {
  user: User | null;
  account: Account | null;
  loading: boolean;
  refresh: () => Promise<Account | null>;
  onWallet: () => void;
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
    <div className="offers">
      <header className="offers-head">
        <h2>Les offres</h2>
      </header>
      <SubscriptionStatus account={account} billing={billing} />
      <div className="plan-grid">
        <article
          className={`plan-card plan-free ${known && !plan ? "is-current" : ""}`}
          aria-label="Offre Gratuit"
        >
          <header>
            <h3>Gratuit</h3>
            {known && !plan && <span className="plan-current">Ton offre</span>}
          </header>
          <p className="plan-price">
            {formatPrice(0)} <small>sans abonnement</small>
          </p>
          <p className="plan-moves">
            <Coins size={18} aria-hidden="true" />
            <strong>0 Move</strong>
            <span>par mois</span>
          </p>
          <ul>
            <li>
              <Check size={15} /> Recharge possible
            </li>
            <li className="is-off">
              <Minus size={15} /> Sans Vestiaire
            </li>
          </ul>
          {user ? (
            !plan && (
              <button className="button secondary" onClick={onWallet}>
                Recharger <ArrowUpRight size={16} />
              </button>
            )
          ) : (
            !loading && (
              <a className="button secondary" href="/connexion/">
                Créer mon compte <ArrowUpRight size={16} />
              </a>
            )
          )}
        </article>
        {planIds.map((id) => {
          const offer = plans[id];
          const current = plan === id;
          return (
            <article
              key={id}
              className={`plan-card plan-${id} ${current ? "is-current" : ""}`}
              aria-label={`Offre ${offer.name}`}
            >
              <header>
                <h3>{offer.name}</h3>
                {current ? (
                  <span className="plan-current">Ton offre</span>
                ) : (
                  id === "medium" && <span className="plan-advised">Recommandé</span>
                )}
              </header>
              <p className="plan-price">
                {formatPrice(offer.priceCents)} <small>par mois</small>
              </p>
              <p className="plan-moves">
                <Coins size={18} aria-hidden="true" />
                <strong>{offer.moves} Moves</strong>
                <span>par mois</span>
              </p>
              <ul>
                <li className={offer.lockerAccess ? "" : "is-off"}>
                  {offer.lockerAccess ? <Check size={15} /> : <Minus size={15} />}{" "}
                  {offer.lockerAccess ? "Vestiaire inclus" : "Sans Vestiaire"}
                </li>
              </ul>
              {!current && (
                <button
                  className="button plan-cta"
                  disabled={off}
                  onClick={() => (plan ? billing.portal() : billing.buy(id))}
                >
                  {billing.busy === id
                    ? "Un instant…"
                    : plan
                      ? "Changer d’offre"
                      : `Choisir ${offer.name}`}
                  <ArrowUpRight size={16} />
                </button>
              )}
            </article>
          );
        })}
      </div>
      <BillingError billing={billing} />
      <p className="offers-terms">
        Résiliable à tout moment. Tes Moves restent acquis.
      </p>
      <PackStrip billing={billing} disabled={loading} />
    </div>
  );
}
