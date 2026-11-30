import { useCallback, useEffect, useRef, useState } from "react";
import { isAuthRetryableFetchError, type User } from "@supabase/supabase-js";
import { isActiveStatus, type PackId, type PlanId } from "./plans";
import { getSupabase } from "./supabase";
import { storedUser } from "./stored-user";

export { storedUser };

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
  admin?: boolean;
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
const RETURN_WINDOW_MS = 20_000;
const READ_TIMEOUT_MS = 8_000;
const SPEND_TIMEOUT_MS = 15_000;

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

/** A session kept in storage: Supabase reports none when its refresh cannot get through. */

function within<T>(ms: number, work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  return Promise.race([
    work,
    new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("timeout")), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

async function api(path: string, body?: unknown): Promise<Response> {
  const { data, error } = (await getSupabase()?.auth.getSession()) ?? {};
  const token = data?.session?.access_token;
  if (!token) {
    // No network is not an expired login: the refresh token must survive it.
    if (error && isAuthRetryableFetchError(error)) throw error;
    return expireSession();
  }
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

export type ReportStatus = "pending" | "refunded" | "refused";

/** The player's report on an unlocked contact that no longer answers. */
export function useContactReport(id: string, enabled: boolean) {
  const [status, setStatus] = useState<ReportStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    let current = true;
    setStatus(null);
    api(`/api/contacts/${encodeURIComponent(id)}/report/`)
      .then(async (res) => {
        if (res.ok && current) setStatus(((await res.json()) as { status: ReportStatus | null }).status);
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [id, enabled]);
  const send = async (note: string) => {
    setBusy(true);
    setFailed(false);
    try {
      const res = await api(`/api/contacts/${encodeURIComponent(id)}/report/`, { note });
      if (!res.ok) throw new Error(String(res.status));
      setStatus(((await res.json()) as { status: ReportStatus }).status);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  return { status, busy, failed, send };
}

/** The plan that gives rights today: a cancelled subscription is the free offer. */
export type ContactCoordinates = {
  name: string;
  email: string;
  phone: string;
  source: string;
  toVerify: boolean;
};
export type CoordinatesState =
  | { state: "loading" }
  | { state: "error" }
  | { state: "ready"; coordinates: ContactCoordinates };

/** Coordinates come from the server, once the contact is unlocked. */
export function useContactCoordinates(id: string, enabled: boolean) {
  const [loaded, setLoaded] = useState<CoordinatesState>({ state: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    let current = true;
    setLoaded({ state: "loading" });
    api(`/api/contacts/${encodeURIComponent(id)}/`)
      .then(async (res) => {
        if (!res.ok) throw new Error(String(res.status));
        const coordinates = (await res.json()) as ContactCoordinates;
        if (current) setLoaded({ state: "ready", coordinates });
      })
      .catch(() => {
        if (current) setLoaded({ state: "error" });
      });
    return () => {
      current = false;
    };
  }, [id, enabled, attempt]);
  return { loaded, retry: () => setAttempt((n) => n + 1) };
}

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
      setUser(session?.user ?? storedUser());
      setSessionKnown(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const refresh = useCallback(async (): Promise<Account | null> => {
    const id = ++latest.current;
    try {
      const read = async () => {
        const res = await api("/api/account");
        if (!res.ok) throw new Error("account");
        return (await res.json()) as Account;
      };
      const next = await within(READ_TIMEOUT_MS, read());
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
    const focused = () => void refresh();
    window.addEventListener("pageshow", restored);
    window.addEventListener("focus", focused);
    return () => {
      window.removeEventListener("pageshow", restored);
      window.removeEventListener("focus", focused);
    };
  }, [userId, refresh]);

  const spend = useCallback(
    async (type: PurchaseType, id: string): Promise<SpendReply | null> => {
      try {
        const send = async () => {
          const res = await api("/api/spend", { type, id });
          if (!res.ok) throw new Error("spend");
          return (await res.json()) as SpendReply;
        };
        const reply = await within(SPEND_TIMEOUT_MS, send());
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
        // The answer may be lost while the debit happened: show what the server says.
        void refresh();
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
 * so success is shown only once a server read shows more Moves or another plan
 * than before paying. Any read counts, even after the window, and a spend lowers
 * the reference. The baseline is saved before leaving because the webhook can
 * beat the redirect.
 */
export function usePaymentReturn(
  userId: string | undefined,
  loading: boolean,
  account: Account | null,
  refresh: () => Promise<Account | null>,
) {
  const [phase, setPhase] = useState<PaymentPhase | null>(null);
  const [polling, setPolling] = useState(false);
  const saved = useRef<Baseline | null>(null);
  const before = useRef<Pick<Baseline, "balance" | "plan"> | null>(null);
  const read = useRef(false);

  useEffect(() => {
    if (read.current) return;
    read.current = true;
    const url = new URL(window.location.href);
    const value = url.searchParams.get("paiement");
    if (value !== "ok" && value !== "annule") return;
    url.searchParams.delete("paiement");
    window.history.replaceState(null, "", url);
    saved.current = takeBaseline();
    setPhase(value === "ok" ? "waiting" : "cancelled");
    setPolling(value === "ok");
  }, []);

  useEffect(() => {
    if (!account || (phase !== "waiting" && phase !== "pending")) return;
    const paid = saved.current;
    const { balance, plan } =
      before.current ?? (paid && paid.user === userId ? paid : account);
    if (account.balance > balance || account.plan !== plan)
      setPhase("confirmed");
    else before.current = { balance: account.balance, plan };
  }, [account, phase, userId]);

  useEffect(() => {
    if (loading || userId) return;
    setPolling(false);
    before.current = null;
    setPhase((current) =>
      current === "waiting"
        ? "signed-out"
        : current === "confirmed" || current === "pending"
          ? null
          : current,
    );
  }, [loading, userId]);

  useEffect(() => {
    if (!polling || loading || !userId) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    // The plan can land before its Moves: keep reading after a success.
    const poll = async () => {
      await refresh();
      if (active) timer = setTimeout(() => void poll(), POLL_MS);
    };
    const deadline = setTimeout(() => {
      setPolling(false);
      setPhase((current) => (current === "waiting" ? "pending" : current));
    }, RETURN_WINDOW_MS);
    void poll();
    return () => {
      active = false;
      clearTimeout(timer);
      clearTimeout(deadline);
    };
  }, [polling, loading, userId, refresh]);

  return {
    phase,
    dismiss: () => {
      setPhase(null);
      setPolling(false);
    },
  };
}
