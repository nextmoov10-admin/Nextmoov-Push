import { useCallback, useEffect, useRef, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { isActiveStatus, type PackId, type PlanId } from "./plans";
import { getSupabase } from "./supabase";

export type LedgerEntry = {
  amount: number;
  kind: string;
  label: string;
  created_at: string;
};
export type PurchaseType = "contact" | "application";
export type Account = {
  balance: number;
  plan: PlanId | null;
  status: string | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  ledger: LedgerEntry[];
  purchases: { item_type: PurchaseType; item_id: string }[];
};
export type SpendReply = {
  result: "ok" | "duplicate" | "insufficient" | "closed";
  balance: number;
};
export type PaymentPhase =
  | "waiting"
  | "confirmed"
  | "pending"
  | "cancelled"
  | "signed-out";

const baselineKey = "nextmove.checkout.baseline";
const POLL_MS = 2_000;
const POLL_ROUNDS = 10;

let expiring = false;

/**
 * The server refused the token. The login page sends a known session straight
 * back to the app, so the local session has to go before leaving. Never resolves:
 * callers stay in their busy state until the page changes.
 */
export async function expireSession(): Promise<never> {
  if (!expiring) {
    expiring = true;
    const client = getSupabase();
    await Promise.race([
      client?.auth.signOut({ scope: "local" }).catch(() => undefined),
      new Promise((resolve) => setTimeout(resolve, 2_000)),
    ]);
    try {
      // signOut keeps the session when the revocation call fails.
      for (const key of Object.keys(localStorage))
        if (/^sb-.+-auth-token$/.test(key)) localStorage.removeItem(key);
      sessionStorage.removeItem("nextmove.auth.recovery");
    } catch {}
    window.location.assign("/connexion/");
  }
  return new Promise<never>(() => {});
}

async function api(path: string, body?: unknown): Promise<Response> {
  const { data } = (await getSupabase()?.auth.getSession()) ?? {};
  const token = data?.session?.access_token;
  if (!token) return expireSession();
  const res = await fetch(path, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      authorization: `Bearer ${token}`,
      ...(body === undefined ? {} : { "content-type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.status === 401) return expireSession();
  return res;
}

/** The plan that gives rights today: a cancelled subscription is the free offer. */
export function currentPlan(account: Account | null): PlanId | null {
  return account?.plan && account.status && isActiveStatus(account.status)
    ? account.plan
    : null;
}

export function ownedIds(account: Account | null, type: PurchaseType) {
  return (account?.purchases ?? [])
    .filter((p) => p.item_type === type)
    .map((p) => p.item_id);
}

export function formatDate(iso: string) {
  return new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Paris",
  }).format(new Date(iso));
}

/**
 * The signed-in player's server state. `account` stays null for a visitor, and
 * while it is unknown nothing may show a balance. `failed` means the read failed.
 */
export function useAccount() {
  const [user, setUser] = useState<User | null>(null);
  const [sessionKnown, setSessionKnown] = useState(false);
  const [account, setAccount] = useState<Account | null>(null);
  const [failed, setFailed] = useState(false);
  // Answers can cross on a phone network: only the latest one may be applied.
  const latest = useRef(0);
  const userId = user?.id;

  useEffect(() => {
    const client = getSupabase();
    if (!client) {
      setSessionKnown(true);
      return;
    }
    const { data } = client.auth.onAuthStateChange((_event, session) => {
      if (expiring) return;
      setUser(session?.user ?? null);
      setSessionKnown(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const refresh = useCallback(async (): Promise<Account | null> => {
    const id = ++latest.current;
    try {
      const res = await api("/api/account");
      if (!res.ok) throw new Error("account");
      const next = (await res.json()) as Account;
      if (id === latest.current) {
        setAccount(next);
        setFailed(false);
      }
      return next;
    } catch {
      if (id === latest.current) setFailed(true);
      return null;
    }
  }, []);

  useEffect(() => {
    latest.current++;
    setAccount(null);
    setFailed(false);
    if (!userId) return;
    void refresh();
    // A page restored by the back button shows what it knew before paying.
    const restored = (event: PageTransitionEvent) => {
      if (event.persisted) void refresh();
    };
    window.addEventListener("pageshow", restored);
    return () => window.removeEventListener("pageshow", restored);
  }, [userId, refresh]);

  const spend = useCallback(
    async (type: PurchaseType, id: string): Promise<SpendReply | null> => {
      try {
        const res = await api("/api/spend", { type, id });
        if (!res.ok) return null;
        const reply = (await res.json()) as SpendReply;
        latest.current++;
        const owned = reply.result === "ok" || reply.result === "duplicate";
        setAccount((current) =>
          current && {
            ...current,
            balance: reply.balance,
            purchases:
              owned &&
              !current.purchases.some(
                (p) => p.item_type === type && p.item_id === id,
              )
                ? [...current.purchases, { item_type: type, item_id: id }]
                : current.purchases,
          },
        );
        void refresh();
        return reply;
      } catch {
        return null;
      }
    },
    [refresh],
  );

  return {
    user,
    account,
    refresh,
    spend,
    failed,
    loading: !sessionKnown || (Boolean(user) && !account && !failed),
  };
}

/** Starts a payment or opens the portal. One request at a time, per screen. */
export function useBilling(user: User | null, account: Account | null) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const sending = useRef(false);

  useEffect(() => {
    // Coming back from Stripe with the back button restores a busy page.
    const restored = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      sending.current = false;
      setBusy(null);
    };
    window.addEventListener("pageshow", restored);
    return () => window.removeEventListener("pageshow", restored);
  }, []);

  const run = async (key: string, action: () => Promise<string>) => {
    if (sending.current) return;
    sending.current = true;
    setBusy(key);
    setError("");
    let message: string;
    try {
      message = await action();
    } catch {
      message = "Paiement indisponible pour le moment. Réessaie dans un instant.";
    }
    // An action that leaves the page answers with an empty message.
    if (!message) return;
    sending.current = false;
    setBusy(null);
    setError(message);
  };

  const toPortal = async () => {
    const res = await api("/api/portal", {});
    if (res.status === 404) return "Aucun abonnement à gérer sur ce compte.";
    if (!res.ok) throw new Error("portal");
    const { url } = (await res.json()) as { url: string };
    window.location.assign(url);
    return "";
  };

  const portal = () => run("portal", toPortal);

  const buy = (product: PlanId | PackId) => {
    if (!user) {
      window.location.assign("/connexion/");
      return;
    }
    return run(product, async () => {
      const res = await api("/api/checkout", { product });
      if (!res.ok) throw new Error("checkout");
      const reply = (await res.json()) as { url?: string; portal?: boolean };
      if (reply.portal) return toPortal();
      if (!reply.url) throw new Error("checkout");
      saveBaseline(user.id, account);
      window.location.assign(reply.url);
      return "";
    });
  };

  return { busy, error, buy, portal };
}

type Baseline = { user: string; balance: number; plan: string | null };

function saveBaseline(user: string, account: Account | null) {
  try {
    if (account)
      sessionStorage.setItem(
        baselineKey,
        JSON.stringify({
          user,
          balance: account.balance,
          plan: account.plan,
        } satisfies Baseline),
      );
    else sessionStorage.removeItem(baselineKey);
  } catch {}
}

function takeBaseline(): Baseline | null {
  try {
    const saved = sessionStorage.getItem(baselineKey);
    sessionStorage.removeItem(baselineKey);
    return saved ? (JSON.parse(saved) as Baseline) : null;
  } catch {
    return null;
  }
}

/**
 * Handles `?paiement=` on the way back from Stripe. Only the webhook credits,
 * so success is shown only once the server's account differs from before paying.
 * The baseline is saved before leaving because the webhook can beat the redirect.
 */
export function usePaymentReturn(
  userId: string | undefined,
  loading: boolean,
  refresh: () => Promise<Account | null>,
) {
  const [phase, setPhase] = useState<PaymentPhase | null>(null);
  const [polling, setPolling] = useState(false);
  const baseline = useRef<Baseline | null>(null);
  const read = useRef(false);

  useEffect(() => {
    if (read.current) return;
    read.current = true;
    const url = new URL(window.location.href);
    const value = url.searchParams.get("paiement");
    if (value !== "ok" && value !== "annule") return;
    url.searchParams.delete("paiement");
    window.history.replaceState(null, "", url);
    baseline.current = takeBaseline();
    setPhase(value === "ok" ? "waiting" : "cancelled");
    setPolling(value === "ok");
  }, []);

  useEffect(() => {
    if (!polling || loading) return;
    if (!userId) {
      setPhase("signed-out");
      return;
    }
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    let confirmed = false;
    let before: Pick<Baseline, "balance" | "plan"> | null =
      baseline.current?.user === userId ? baseline.current : null;
    const settle = (next: PaymentPhase) =>
      setPhase((current) => (current === "waiting" ? next : current));
    const poll = async (round: number) => {
      const account = await refresh();
      if (!active) return;
      if (account) {
        before ??= { balance: account.balance, plan: account.plan };
        if (account.balance !== before.balance || account.plan !== before.plan)
          confirmed = true;
      }
      if (confirmed) settle("confirmed");
      // The plan can land before its Moves: keep reading after a success.
      if (round < POLL_ROUNDS)
        timer = setTimeout(() => void poll(round + 1), POLL_MS);
      else if (!confirmed) settle("pending");
    };
    void poll(0);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [polling, loading, userId, refresh]);

  return { phase, dismiss: () => setPhase(null) };
}
