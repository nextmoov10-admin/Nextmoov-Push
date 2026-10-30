"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { User } from "@supabase/supabase-js";
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  Eye,
  EyeOff,
  LockKeyhole,
  LogOut,
} from "lucide-react";
import { NextMoveMascot } from "./next-move-mascot";
import { authError, authRedirectUrl, getSupabase } from "@/lib/supabase";

type Mode = "login" | "signup" | "forgot" | "reset";
const recoveryKey = "nextmove.auth.recovery";

export function AccountAccess() {
  const [mode, setMode] = useState<Mode>("signup");
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [configured, setConfigured] = useState(true);
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    const fragment = new URLSearchParams(window.location.hash.slice(1));
    if (fragment.has("error") || fragment.has("error_code")) {
      setError(
        "Ce lien a expiré ou a déjà été utilisé. Demande un nouveau lien ou connecte-toi.",
      );
      window.history.replaceState(null, "", window.location.pathname);
      setMode("login");
    }
    const client = getSupabase();
    if (!client) {
      setConfigured(false);
      setLoading(false);
      return;
    }
    const { data } = client.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      setUser(session?.user ?? null);
      if (event === "PASSWORD_RECOVERY" && session) {
        sessionStorage.setItem(recoveryKey, session.user.id);
        setMode("reset");
        setPassword("");
        setNotice("");
      } else if (!session) {
        sessionStorage.removeItem(recoveryKey);
        setMode((current) => (current === "reset" ? "login" : current));
      } else if (sessionStorage.getItem(recoveryKey) === session.user.id) {
        setMode("reset");
      }
      setLoading(false);
    });
    // Verify a restored session with Auth; this UI never grants paid access.
    client.auth
      .getUser()
      .then(({ error: verificationError }) => {
        if (
          active &&
          verificationError &&
          verificationError.name !== "AuthSessionMissingError"
        ) {
          setError(
            "Ta session n’a pas pu être vérifiée. Reconnecte-toi ou réessaie dans un instant.",
          );
        }
      })
      .catch(() => {
        if (active)
          setError("Connexion au service momentanément indisponible.");
      });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  function changeMode(next: Mode) {
    setMode(next);
    setPassword("");
    setConfirm("");
    setVisible(false);
    setError("");
    setNotice("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const client = getSupabase();
    if (!client) return;
    setError("");
    setNotice("");
    if (mode === "reset" && password !== confirm) {
      setError("Les deux mots de passe doivent être identiques.");
      return;
    }
    setBusy(true);
    try {
      if (mode === "signup") {
        const { error } = await client.auth.signUp({
          email: email.trim(),
          password,
          options: { emailRedirectTo: authRedirectUrl() },
        });
        if (error) throw error;
        setPassword("");
        setNotice(
          "Si cette adresse peut être inscrite, un e-mail de confirmation vient de lui être envoyé. Consulte aussi les indésirables. Si tu as déjà un compte, connecte-toi.",
        );
      } else if (mode === "login") {
        const { error } = await client.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) throw error;
        setPassword("");
      } else if (mode === "forgot") {
        const { error } = await client.auth.resetPasswordForEmail(
          email.trim(),
          { redirectTo: authRedirectUrl() },
        );
        if (error) throw error;
        setNotice(
          "Si un compte correspond à cette adresse, tu recevras un lien pour choisir un nouveau mot de passe. Consulte aussi les indésirables.",
        );
      } else {
        const { error } = await client.auth.updateUser({ password });
        if (error) throw error;
        sessionStorage.removeItem(recoveryKey);
        setPassword("");
        setConfirm("");
        setMode("login");
        setNotice("Ton mot de passe a bien été modifié.");
      }
    } catch (error) {
      setError(authError(error && typeof error === "object" ? error : {}));
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    const client = getSupabase();
    if (!client || busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const { error } = await client.auth.signOut({ scope: "local" });
      if (error) throw error;
      sessionStorage.removeItem(recoveryKey);
      setUser(null);
      changeMode("login");
    } catch (error) {
      setError(authError(error && typeof error === "object" ? error : {}));
    } finally {
      setBusy(false);
    }
  }

  const account = Boolean(user) && mode !== "reset";
  const title = account
    ? "Bienvenue dans le club."
    : mode === "signup"
      ? "Ton prochain move commence ici."
      : mode === "login"
        ? "Prêt pour la suite ?"
        : mode === "forgot"
          ? "On te remet dans le jeu."
          : "Un nouveau départ.";
  return (
    <div className="auth-shell">
      <header className="auth-header">
        <a className="auth-brand" href="/" aria-label="NEXT MOVE — accueil">
          <img
            src="/images/brand-wordmark.png"
            alt="NEXT MOVE"
            width="1774"
            height="887"
          />
        </a>
        <a className="auth-back" href="/">
          <ArrowLeft size={16} />
          <span>Explorer l’aperçu</span>
        </a>
      </header>
      <main id="main-content" className="auth-layout">
        <section className="auth-story" aria-labelledby="auth-title">
          <span className="eyebrow">LE TERRAIN T’ATTEND</span>
          <h1 id="auth-title">{title}</h1>
          <p>
            Les bons contacts. Les bonnes opportunités.
            <br />À toi de faire le prochain pas.
          </p>
          <div className="auth-illustration">
            <NextMoveMascot role="welcome" />
            <span>NEXT MOVE / FOOTBALL CONNECTIONS</span>
          </div>
          <div className="auth-story-footer">
            <span>01 — REJOINS LE CLUB</span>
            <span>À TON RYTHME.</span>
          </div>
        </section>
        <section className="auth-panel" aria-label="Accès au compte">
          {loading ? (
            <p role="status">Chargement de ton espace…</p>
          ) : !configured ? (
            <p role="alert">
              La connexion est en cours de configuration. Reviens dans un
              instant.
            </p>
          ) : (
            <>
              {account ? (
                <>
                  <span className="auth-plan-label">
                    <Check size={15} /> COMPTE CRÉÉ
                  </span>
                  <h2>Ton espace personnel</h2>
                  <p className="auth-email">{user?.email}</p>
                  <div className="auth-account-note">
                    <LockKeyhole size={19} />
                    <p>
                      Ton compte est réel. L’application reste en aperçu : le
                      profil joueur et les Moves de démonstration ne sont pas
                      rattachés à ton compte.
                    </p>
                  </div>
                  <a className="button primary full" href="/">
                    Explorer NEXT MOVE <ArrowUpRight size={17} />
                  </a>
                  <button
                    className="auth-text-button"
                    onClick={signOut}
                    disabled={busy}
                  >
                    <LogOut size={16} />
                    {busy ? "Déconnexion…" : "Se déconnecter de cet appareil"}
                  </button>
                </>
              ) : (
                <>
                  {(mode === "signup" || mode === "login") && (
                    <div
                      className="auth-switch"
                      aria-label="Choisir une action"
                    >
                      <button
                        type="button"
                        aria-pressed={mode === "signup"}
                        onClick={() => changeMode("signup")}
                        disabled={busy}
                      >
                        Créer un compte
                      </button>
                      <button
                        type="button"
                        aria-pressed={mode === "login"}
                        onClick={() => changeMode("login")}
                        disabled={busy}
                      >
                        Se connecter
                      </button>
                    </div>
                  )}
                  <h2>
                    {mode === "signup"
                      ? "Entre dans le jeu."
                      : mode === "login"
                        ? "Heureux de te revoir."
                        : mode === "forgot"
                          ? "Mot de passe oublié ?"
                          : "Choisis ton mot de passe."}
                  </h2>
                  <p className="auth-intro">
                    {mode === "signup"
                      ? "Un compte gratuit. Aucun abonnement imposé."
                      : mode === "login"
                        ? "Retrouve ton compte NEXT MOVE."
                        : mode === "forgot"
                          ? "Indique ton e-mail pour recevoir un lien de récupération."
                          : "Au moins 8 caractères pour protéger ton compte."}
                  </p>
                  <form onSubmit={submit} className="auth-form">
                    {mode !== "reset" && (
                      <label htmlFor="auth-email">
                        Adresse e-mail
                        <input
                          id="auth-email"
                          type="email"
                          name="email"
                          autoComplete="email"
                          required
                          maxLength={254}
                          value={email}
                          onChange={(event) => setEmail(event.target.value)}
                          disabled={busy}
                          placeholder="toi@exemple.fr"
                        />
                      </label>
                    )}
                    {mode !== "forgot" && (
                      <div className="auth-field">
                        <label htmlFor="auth-password">
                          {mode === "reset"
                            ? "Nouveau mot de passe"
                            : "Mot de passe"}
                        </label>
                        <span className="auth-password">
                          <input
                            id="auth-password"
                            name="password"
                            type={visible ? "text" : "password"}
                            autoComplete={
                              mode === "login"
                                ? "current-password"
                                : "new-password"
                            }
                            minLength={mode === "login" ? undefined : 8}
                            required
                            value={password}
                            onChange={(event) =>
                              setPassword(event.target.value)
                            }
                            disabled={busy}
                            aria-describedby={
                              mode === "signup" ? "password-hint" : undefined
                            }
                          />
                          <button
                            type="button"
                            aria-label={
                              visible
                                ? "Masquer le mot de passe"
                                : "Afficher le mot de passe"
                            }
                            aria-pressed={visible}
                            onClick={() => setVisible(!visible)}
                          >
                            {visible ? <EyeOff size={18} /> : <Eye size={18} />}
                          </button>
                        </span>
                      </div>
                    )}
                    {mode === "signup" && (
                      <small id="password-hint">
                        8 caractères minimum. Choisis un mot de passe unique.
                      </small>
                    )}
                    {mode === "reset" && (
                      <label htmlFor="auth-confirm">
                        Confirmer le mot de passe
                        <input
                          id="auth-confirm"
                          type={visible ? "text" : "password"}
                          autoComplete="new-password"
                          required
                          minLength={8}
                          value={confirm}
                          onChange={(event) => setConfirm(event.target.value)}
                          disabled={busy}
                        />
                      </label>
                    )}
                    {mode === "login" && (
                      <button
                        type="button"
                        className="auth-text-button auth-forgot"
                        onClick={() => changeMode("forgot")}
                        disabled={busy}
                      >
                        Mot de passe oublié ?
                      </button>
                    )}
                    <button
                      className="button primary full"
                      type="submit"
                      disabled={busy}
                    >
                      {busy
                        ? "Un instant…"
                        : mode === "signup"
                          ? "Créer mon compte gratuit"
                          : mode === "login"
                            ? "Me connecter"
                            : mode === "forgot"
                              ? "Recevoir le lien"
                              : "Enregistrer mon mot de passe"}
                      <ArrowUpRight size={17} />
                    </button>
                  </form>
                  {mode === "forgot" && (
                    <button
                      className="auth-text-button"
                      onClick={() => changeMode("login")}
                      disabled={busy}
                    >
                      <ArrowLeft size={15} />
                      Retour à la connexion
                    </button>
                  )}
                </>
              )}
              {error && (
                <p className="auth-feedback auth-error" role="alert">
                  {error}
                </p>
              )}
              {notice && (
                <p className="auth-feedback" role="status">
                  {notice}
                </p>
              )}
              {mode !== "reset" && (
                <div className="auth-offers">
                  <p className="eyebrow">LES FORMULES À VENIR</p>
                  <div>
                    <span>
                      <strong>Gratuit</strong>
                      <small>Sans abonnement</small>
                    </span>
                    <p>
                      Découvrir le catalogue et acheter des Moves à la demande.
                      Le Vestiaire est réservé au Premium.
                    </p>
                  </div>
                  <div>
                    <span>
                      <strong>
                        Premium <i>+</i>
                      </strong>
                      <small>Pour aller plus loin</small>
                    </span>
                    <p>
                      Des Moves inclus périodiquement et l’accès au Vestiaire.
                      Recharge de Moves possible aussi.
                    </p>
                  </div>
                  <small>
                    Les achats et l’abonnement seront disponibles après
                    l’ouverture des paiements. Aucun prélèvement aujourd’hui.
                  </small>
                </div>
              )}
            </>
          )}
        </section>
      </main>
    </div>
  );
}
