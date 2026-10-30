"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { ArrowUpRight, Coins, LogOut, Sparkles, UserRound } from "lucide-react";
import { authError, getSupabase } from "@/lib/supabase";

type AccountAction = "profile" | "wallet" | "plans";

export function AuthEntry({
  onAction,
}: {
  onAction: (action: AccountAction) => void;
}) {
  const [user, setUser] = useState<User | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    const client = getSupabase();
    if (!client) return;
    const { data } = client.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      if (!session) setOpen(false);
    });
    return () => data.subscription.unsubscribe();
  }, []);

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
      <a
        className="auth-entry"
        href="/connexion/"
        aria-label="Se connecter ou créer un compte"
      >
        <UserRound size={18} />
        <span>Connexion</span>
      </a>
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
        className="auth-entry"
        ref={trigger}
        aria-label="Mon compte"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => {
          setOpen(!open);
          setError("");
        }}
      >
        <UserRound size={18} />
        <span>Mon compte</span>
      </button>
      {open && (
        <nav
          id={panelId}
          className="account-dropdown"
          aria-label="Actions du compte"
        >
          <div className="account-dropdown-identity">
            <span className="eyebrow">CONNECTÉ À NEXT MOVE</span>
            <strong>{user.email}</strong>
          </div>
          {(
            [
              {
                action: "profile",
                label: "Mon profil joueur",
                icon: UserRound,
              },
              { action: "wallet", label: "Mes Moves", icon: Coins },
              { action: "plans", label: "Découvrir Premium", icon: Sparkles },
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
          <p className="account-dropdown-note">
            Profil et Moves en démonstration.
          </p>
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
