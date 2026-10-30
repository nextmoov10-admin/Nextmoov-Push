import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | undefined;

/** Browser-only client. Public configuration is embedded by the static build. */
export function getSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (typeof window === "undefined" || !url || !key) return null;
  client ??= createClient(url, key, {
    auth: {
      flowType: "implicit",
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
  return client;
}

export function authRedirectUrl() {
  return new URL("/connexion/", window.location.origin).href;
}

export function authError(error: { code?: string; status?: number }) {
  if (error.status === 429 || error.code?.includes("rate_limit"))
    return "Trop de tentatives. Patiente quelques minutes avant de réessayer.";
  switch (error.code) {
    case "invalid_credentials":
      return "L’e-mail ou le mot de passe est incorrect.";
    case "email_not_confirmed":
      return "Confirme ton adresse e-mail avec le lien reçu avant de te connecter.";
    case "weak_password":
      return "Choisis un mot de passe plus robuste, avec au moins 8 caractères.";
    case "same_password":
      return "Choisis un mot de passe différent de l’ancien.";
    case "signup_disabled":
      return "Les inscriptions sont momentanément fermées.";
    case "email_address_invalid":
      return "Vérifie le format de ton adresse e-mail.";
    default:
      return "Impossible de terminer cette action. Vérifie ta connexion et réessaie dans un instant.";
  }
}
