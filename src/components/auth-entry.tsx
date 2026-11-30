"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { ArrowUpRight, LogOut, Sparkles, UserRound } from "lucide-react";
import { MoveCoin } from "./move-coin";
import { storedUser } from "@/lib/account";
import { authError, getSupabase } from "@/lib/supabase";

type AccountAction = "profile" | "wallet" | "plans";

/** The signed-in player, or null. Follows sign-in and sign-out. */
function useAccountUser() {
  const [user, setUser] = useState<User | null>(null);
  useEffect(() => {
    const client = getSupabase();
    if (!client) return;
    const { data } = client.auth.onAuthStateChange((_event, session) => setUser(session?.user ?? storedUser()));
    return () => data.subscription.unsubscribe();
  }, []);
  return user;
}

/** For a visitor only: the way in. A signed-in player uses the bubble of their account. */
export function AuthEntry() {
  const user = useAccountUser();
  if (user) return null;
  return (
    <a className="auth-entry" href="/connexion/" aria-label="Se connecter ou créer un compte">
      <UserRound size={18} />
      <span>Connexion</span>
    </a>
  );
}

/**
 * The bubble at the end of the bar. For a visitor it opens the profile; for a signed-in
 * player it opens the account menu (profile, Moves, offers, sign out).
 */
export function AccountChip({
  children,
  title,
  current,
  onAction,
}: {
  children: React.ReactNode;
  title: string;
  current: boolean;
  onAction: (action: AccountAction) => void;
}) {
  const user = useAccountUser();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!user) setOpen(false);
  }, [user]);
  useEffect(() => {
    if (!open) return;
    function outside(event: PointerEvent) {
      if (!container.current?.contains(event.target as Node)) setOpen(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  async function signOut() {
    const client = getSupabase();
    if (!client || busy) return;
    setBusy(true);
    setError("");
    try {
      const { error } = await client.auth.signOut({ scope: "local" });
      if (error) throw error;
      sessionStorage.removeItem("nextmove.auth.recovery");
      setOpen(false);
    } catch (error) {
      setError(authError(error && typeof error === "object" ? error : {}));
    } finally {
      setBusy(false);
    }
  }

  if (!user)
    return (
      <button
        className="account-chip"
        aria-label="Ouvrir mon profil"
        title={title}
        aria-current={current ? "page" : undefined}
        onClick={() => onAction("profile")}
      >
        {children}
      </button>
    );

  return (
    <div
      className="account-disclosure"
      ref={container}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button
        className="account-chip"
        ref={trigger}
        aria-label="Mon compte"
        title={title}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => {
          setOpen(!open);
          setError("");
        }}
      >
        {children}
      </button>
      {open && (
        <nav id={panelId} className="account-dropdown" aria-label="Actions du compte">
          <div className="account-dropdown-identity">
            <span className="eyebrow">CONNECTÉ À NEXTMOOV</span>
            <strong>{user.email}</strong>
          </div>
          {(
            [
              { action: "profile", label: "Mon profil joueur", icon: UserRound },
              { action: "wallet", label: "Mes Moves", icon: MoveCoin },
              { action: "plans", label: "Les offres", icon: Sparkles },
            ] as const
          ).map(({ action, label, icon: Icon }) => (
            <button
              key={action}
              onClick={() => {
                setOpen(false);
                onAction(action);
              }}
            >
              <Icon size={17} />
              <span>{label}</span>
              <ArrowUpRight size={14} />
            </button>
          ))}
          <button className="account-signout" onClick={signOut} disabled={busy}>
            <LogOut size={17} />
            <span>{busy ? "Déconnexion…" : "Se déconnecter"}</span>
          </button>
          {error && (
            <p className="account-dropdown-error" role="alert">
              {error}
            </p>
          )}
        </nav>
      )}
    </div>
  );
}
