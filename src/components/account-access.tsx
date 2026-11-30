"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { PitchBackdrop } from "./pitch-backdrop";
import type { User } from "@supabase/supabase-js";
import { ArrowLeft, ArrowUpRight, Eye, EyeOff } from "lucide-react";
import { authError, authRedirectUrl, getSupabase } from "@/lib/supabase";
import { isOffer, saveOfferIntent, type OfferId } from "@/lib/offer-intent";
import { takePathClub } from "@/lib/path-intent";
import { formatPrice, packs, plans } from "@/lib/plans";

type Mode = "login" | "signup" | "forgot" | "reset";
const recoveryKey = "nextmove.auth.recovery";

const offerLabel = (offer: OfferId) =>
  Object.hasOwn(plans, offer)
    ? `${plans[offer as keyof typeof plans].name} · ${formatPrice(plans[offer as keyof typeof plans].priceCents)} par mois`
    : `${packs[offer as keyof typeof packs].moves} Moves · ${formatPrice(packs[offer as keyof typeof packs].priceCents)}`;

export function AccountAccess({ visual }: { visual?: ReactNode }) {
  const [mode, setMode] = useState<Mode>("signup");
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [configured, setConfigured] = useState(true);
  const [busy, setBusy] = useState(false);
  const [firstName, setFirstName] = useState("");
  const [nameError, setNameError] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState("");
  const [emailError, setEmailError] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const errorBox = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (error) errorBox.current?.focus();
  }, [error]);
  const [notice, setNotice] = useState("");
  const [offer, setOffer] = useState<OfferId | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const chosen = params.get("offre");
    if (isOffer(chosen)) {
      saveOfferIntent(chosen);
      setOffer(chosen);
    }
    if (params.get("mode") === "connexion") setMode("login");
  }, []);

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
    // Keep a recovery callback on its form until the password is saved.
    if (fragment.get("type") === "recovery" && fragment.has("access_token")) {
      setMode("reset");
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
    setEmailError("");
    setPasswordError("");
    setNameError("");
  }

  const asksEmail = mode !== "reset";
  const asksPassword = mode !== "forgot";
  const newPassword = mode === "signup" || mode === "reset";
  const emailProblem = () =>
    /^\S+@\S+\.\S+$/.test(email.trim())
      ? ""
      : "Indique une adresse e-mail valide, par exemple toi@exemple.fr.";
  const passwordProblem = () =>
    !password
      ? "Indique ton mot de passe."
      : newPassword && password.length < 8
        ? "Ton mot de passe doit faire au moins 8 caractères."
        : "";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const client = getSupabase();
    if (!client) return;
    setError("");
    setNotice("");
    const badEmail = asksEmail ? emailProblem() : "";
    const badPassword = asksPassword ? passwordProblem() : "";
    const badName = mode === "signup" && firstName.trim().length < 2 ? "Indique ton prénom." : "";
    setNameError(badName);
    setEmailError(badEmail);
    setPasswordError(badPassword);
    if (badName || badEmail || badPassword) {
      document.getElementById(badName ? "auth-first-name" : badEmail ? "auth-email" : "auth-password")?.focus();
      return;
    }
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
          options: { emailRedirectTo: authRedirectUrl(), data: { first_name: firstName.trim().slice(0, 40) } },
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

  useEffect(() => {
    if (!loading && user && mode !== "reset" && !busy) {
      // Coming from the public path: the app opens on the club the player was looking at.
      const club = takePathClub();
      window.location.replace(club ? `/app/#network/${club}` : "/app/");
    }
  }, [loading, user, mode, busy]);

  const account = Boolean(user) && mode !== "reset";
  const title = account
    ? "À toi de jouer."
    : mode === "signup"
      ? "Ton prochain move commence ici."
      : mode === "login"
        ? "Prêt pour la suite ?"
        : mode === "forgot"
          ? "On te remet dans le jeu."
          : "Un nouveau départ.";
  return (
    <div className="auth-shell">
      <PitchBackdrop />
      <header className="auth-header">
        <a className="auth-brand" href="/" aria-label="NextMoov — accueil">
          <img
            src="/images/brand-nextmoov.webp"
            alt="NextMoov"
            width="360"
            height="119"
          />
        </a>
      </header>
      <main id="main-content" className="auth-layout">
        <section className="auth-story" aria-labelledby="auth-title">
          <h1 id="auth-title">{title}</h1>
          {offer && (
            <>
              <p className="auth-offer">
                Offre choisie : <strong>{offerLabel(offer)}</strong>
                <br />
                Le paiement suit la création de ton compte.
              </p>
              <ol className="auth-steps" aria-label="Les étapes">
                <li aria-current="step">Ton compte</li>
                <li>Paiement</li>
                <li>Tes Moves</li>
              </ol>
            </>
          )}
          <p>
            Les bons contacts. Les bonnes opportunités. À toi de faire le
            prochain pas.
          </p>
          {visual}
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
                <p role="status">Ouverture de NextMoov…</p>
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
                      ? "Ton compte d’abord, ton abonnement ensuite : l’espace membre est réservé aux abonnés."
                      : mode === "login"
                        ? "Retrouve ton compte NextMoov."
                        : mode === "forgot"
                          ? "Indique ton e-mail pour recevoir un lien de récupération."
                          : "Au moins 8 caractères pour protéger ton compte."}
                  </p>
              {error && (
                <p className="auth-feedback auth-error" role="alert" ref={errorBox} tabIndex={-1}>
                  {error}
                </p>
              )}
              {notice && (
                <p className="auth-feedback" role="status">
                  {notice}
                </p>
              )}
                  <form onSubmit={submit} className="auth-form" noValidate>
                    {mode === "signup" && (
                      <label htmlFor="auth-first-name">
                        Prénom
                        <input
                          id="auth-first-name"
                          type="text"
                          name="given-name"
                          autoComplete="given-name"
                          required
                          maxLength={40}
                          value={firstName}
                          onChange={(event) => {
                            setFirstName(event.target.value);
                            if (nameError) setNameError("");
                          }}
                          aria-invalid={nameError ? true : undefined}
                          aria-describedby={nameError ? "auth-first-name-error" : undefined}
                          disabled={busy}
                          placeholder="Ton prénom"
                        />
                        {nameError && (
                          <small className="auth-field-error" id="auth-first-name-error">
                            {nameError}
                          </small>
                        )}
                      </label>
                    )}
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
                          onChange={(event) => {
                            setEmail(event.target.value);
                            if (emailError) setEmailError("");
                          }}
                          onBlur={() => setEmailError(email ? emailProblem() : "")}
                          aria-invalid={emailError ? true : undefined}
                          aria-describedby={emailError ? "auth-email-error" : undefined}
                          disabled={busy}
                          placeholder="toi@exemple.fr"
                        />
                        {emailError && (
                          <small className="auth-field-error" id="auth-email-error">
                            {emailError}
                          </small>
                        )}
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
                            onChange={(event) => {
                              setPassword(event.target.value);
                              if (passwordError) setPasswordError("");
                            }}
                            onBlur={() => setPasswordError(password ? passwordProblem() : "")}
                            aria-invalid={passwordError ? true : undefined}
                            disabled={busy}
                            aria-describedby={
                              passwordError
                                ? "auth-password-error"
                                : mode === "signup"
                                  ? "password-hint"
                                  : undefined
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
                    {passwordError && (
                      <small className="auth-field-error" id="auth-password-error">
                        {passwordError}
                      </small>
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
                          ? "Créer mon compte"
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
            </>
          )}
        </section>
      </main>
    </div>
  );
}
