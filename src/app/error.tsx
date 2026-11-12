"use client";
import "./landing.css";

/** Keeps the player on a page they can act from when a screen fails. */
export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="lp lp-error">
      <p className="lp-step">Petit contretemps</p>
      <h1>Cette page n’a pas pu s’afficher</h1>
      <p>Ton compte et tes Moves ne sont pas touchés. Réessaie dans un instant.</p>
      <div className="lp-actions">
        <button className="lp-btn" type="button" onClick={() => retry()}>
          Réessayer
        </button>
        <a className="lp-btn lp-btn-quiet" href="/">
          Retour à l’accueil
        </a>
      </div>
    </main>
  );
}
