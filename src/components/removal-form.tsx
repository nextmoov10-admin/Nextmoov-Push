"use client";
import { useState } from "react";

/** The public form of « Vous êtes référencé ? »: a request the team checks, then applies. */
export function RemovalForm({ email }: { email: string }) {
  const [state, setState] = useState<"idle" | "busy" | "done" | "error" | "many">("idle");

  async function send(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setState("busy");
    try {
      const res = await fetch("/api/removal/", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(Object.fromEntries(form)),
      });
      setState(res.ok ? "done" : res.status === 429 ? "many" : "error");
    } catch {
      setState("error");
    }
  }

  if (state === "done")
    return (
      <div className="lg-form is-done" role="status">
        <strong>Votre demande est enregistrée.</strong>
        <p>
          Nous retirons vos coordonnées dès que la demande est contrôlée, et au plus tard sous un mois. Nous ne
          vous écrirons que si nous avons besoin d’une précision pour retrouver votre fiche.
        </p>
      </div>
    );

  return (
    <form className="lg-form" onSubmit={send}>
      <div className="lg-field">
        <label htmlFor="rm-name">Votre nom et prénom</label>
        <input id="rm-name" name="name" required minLength={2} maxLength={120} autoComplete="name" />
      </div>
      <div className="lg-field">
        <label htmlFor="rm-club">Votre club</label>
        <input id="rm-club" name="club" maxLength={160} autoComplete="organization" />
      </div>
      <div className="lg-field">
        <label htmlFor="rm-value">Le numéro ou l’adresse e-mail à retirer</label>
        <input id="rm-value" name="value" required minLength={3} maxLength={200} aria-describedby="rm-value-help" />
        <p id="rm-value-help">Tel qu’il est publié sur le site de votre club, pour que nous retrouvions la fiche.</p>
      </div>
      <div className="lg-field">
        <label htmlFor="rm-email">Votre e-mail, si nous avons besoin d’une précision (facultatif)</label>
        <input id="rm-email" name="email" type="email" maxLength={160} autoComplete="email" />
      </div>
      <div className="lg-field">
        <label htmlFor="rm-message">Précision (facultatif)</label>
        <textarea id="rm-message" name="message" rows={3} maxLength={600} />
      </div>
      <div className="lg-trap" aria-hidden="true">
        <label htmlFor="rm-website">Ne remplissez pas ce champ</label>
        <input id="rm-website" name="website" tabIndex={-1} autoComplete="off" />
      </div>
      <button type="submit" disabled={state === "busy"}>
        {state === "busy" ? "Envoi…" : "Demander le retrait"}
      </button>
      {state === "error" && (
        <p className="lg-form-error" role="alert">
          L’envoi n’a pas abouti. Réessayez, ou écrivez à <a href={`mailto:${email}`}>{email}</a>.
        </p>
      )}
      {state === "many" && (
        <p className="lg-form-error" role="alert">
          Trop de demandes depuis cette connexion. Écrivez à <a href={`mailto:${email}`}>{email}</a>.
        </p>
      )}
    </form>
  );
}
