"use client";

import { useEffect, useState } from "react";
import { UserRound } from "lucide-react";
import { getSupabase } from "@/lib/supabase";

export function AuthEntry() {
  const [connected, setConnected] = useState(false);
  useEffect(() => {
    const client = getSupabase();
    if (!client) return;
    const { data } = client.auth.onAuthStateChange((_event, session) => {
      setConnected(Boolean(session));
    });
    return () => data.subscription.unsubscribe();
  }, []);
  return (
    <a
      className="auth-entry"
      href="/connexion/"
      aria-label={
        connected ? "Gérer mon compte" : "Se connecter ou créer un compte"
      }
    >
      <UserRound size={18} />
      <span>{connected ? "Mon compte" : "Connexion"}</span>
    </a>
  );
}
