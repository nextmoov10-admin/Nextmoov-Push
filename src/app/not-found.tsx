import type { Metadata } from "next";
import "./landing.css";

export const metadata: Metadata = { title: "Page introuvable — NEXT MOVE" };

export default function NotFound() {
  return (
    <main className="lp lp-error">
      <p className="lp-step">Hors-jeu</p>
      <h1>Cette page n’existe pas</h1>
      <p>Le lien est peut-être ancien. Le terrain, lui, est toujours là.</p>
      <div className="lp-actions">
        <a className="lp-btn" href="/">
          Retour à l’accueil
        </a>
        <a className="lp-btn lp-btn-quiet" href="/app/#network">
          Voir les clubs
        </a>
      </div>
    </main>
  );
}
