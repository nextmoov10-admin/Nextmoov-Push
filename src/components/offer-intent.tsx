"use client";

import { useEffect, useRef, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { useBilling, type Account } from "@/lib/account";
import { takeOfferIntent } from "@/lib/offer-intent";

/** Continues to payment with the offer chosen on the sales page before sign-up. */
export function OfferIntent({
  user,
  account,
}: {
  user: User | null;
  account: Account | null;
}) {
  const billing = useBilling(user, account);
  const started = useRef(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (started.current || !user || !account) return;
    started.current = true;
    const offer = takeOfferIntent();
    if (!offer) return;
    setOpen(true);
    void billing.buy(offer);
  }, [user, account, billing]);

  if (!open) return null;
  return (
    <div className="offer-intent" role="status">
      <div>
        {billing.error ? (
          <>
            <p role="alert">{billing.error}</p>
            <button className="button secondary" onClick={() => setOpen(false)}>
              Fermer
            </button>
          </>
        ) : (
          <p>On prépare ton paiement…</p>
        )}
      </div>
    </div>
  );
}
