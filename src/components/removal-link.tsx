"use client";
import { useEffect, useState } from "react";

/** Lands from the personal link of an information message. Nothing is removed before the click. */
export function RemovalLink({ email }: { email: string }) {
  const [token, setToken] = useState<string | null>(null);
  const [state, setState] = useState<"idle" | "busy" | "done" | "unknown" | "error">("idle");
  useEffect(() => setToken(new URLSearchParams(window.location.search).get("t") ?? ""), []);

  async function remove() {
    setState("busy");
    try {
      const res = await fetch("/api/removal/", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token }),
      });
      setState(res.ok ? "done" : res.status === 404 ? "unknown" : "error");
    } catch {
      setState("error");
    }
  }

  if (token === null) return null;
  if (state === "done")
    return (
      <div className="lg-form is-done" role="status">
        <strong>C’est fait : vos coordonnées sont retirées.</strong>
        <p>
          Elles ne sont plus visibles par aucun joueur et ne seront plus relevées par notre robot. Vous n’avez rien
          d’autre à faire.
        </p>
      </div>
    );
  if (!token || state === "unknown")
    return (
      <div className="lg-form" role="alert">
        <strong>Ce lien n’est pas reconnu.</strong>
        <p>
          Utilisez le <a href="/personnes-referencees/#retrait">formulaire de retrait</a> ou écrivez à{" "}
          <a href={`mailto:${email}`}>{email}</a>.
        </p>
      </div>
    );
  return (
    <div className="lg-form">
      <p>
        En confirmant, vos coordonnées sont retirées immédiatement de NextMoov, y compris chez les joueurs qui les
        avaient obtenues.
      </p>
      <button type="button" onClick={remove} disabled={state === "busy"}>
        {state === "busy" ? "Retrait en cours…" : "Retirer mes coordonnées"}
      </button>
      {state === "error" && (
        <p className="lg-form-error" role="alert">
          Le retrait n’a pas abouti. Réessayez, ou écrivez à <a href={`mailto:${email}`}>{email}</a>.
        </p>
      )}
    </div>
  );
}
