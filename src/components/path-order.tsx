"use client";

import { ArrowRight, Check } from "lucide-react";
import { useEffect, useState } from "react";
import { reachText } from "@/lib/plan-reach";
import { formatPrice, plans, type PlanId } from "@/lib/plans";
import { Ambient, Crest } from "./path-finder";

type Order = {
  plan: PlanId | null;
  firstName: string;
  payer: "self" | "parent";
  club: { id: string; name: string; logo: string | null; initials: string } | null;
  role: string;
  state: "open" | "paid" | "expired";
  priceCents: number | null;
  moves: number | null;
  url: string | null;
};

function useOrder() {
  const [order, setOrder] = useState<Order | null>(null);
  const [missing, setMissing] = useState(false);
  const [id, setId] = useState("");
  useEffect(() => {
    const s = new URLSearchParams(window.location.search).get("s") ?? "";
    setId(s);
    fetch(`/api/path/order/?s=${encodeURIComponent(s)}`, { signal: AbortSignal.timeout(20_000) })
      .then(async (res) => (res.ok ? setOrder((await res.json()) as Order) : setMissing(true)))
      .catch(() => setMissing(true));
  }, []);
  return { order, missing, id };
}

function Shell({ order, children }: { order: Order | null; children: React.ReactNode }) {
  return (
    <div className="lp pw">
      {order?.club && <Ambient club={order.club} />}
      <header className="pw-top">
        <a href="/" aria-label="NextMoov, accueil">
          <img src="/images/brand-nextmoov.webp" alt="NextMoov" width={558} height={180} />
        </a>
      </header>
      <main className="pw-main" id="main-content">
        <section className="pw-narrow">{children}</section>
      </main>
    </div>
  );
}

const Missing = () => (
  <>
    <h1>Ce lien n’est plus valable.</h1>
    <p className="pw-lead">Un lien de paiement dure 24 heures. Demande-en un nouveau depuis NextMoov.</p>
    <a className="pw-cta" href="/decouvrir/">
      Retour aux clubs
    </a>
  </>
);

/** What a parent sees: who asks, for what, how much and how often. Then Stripe. */
export function ParentPage() {
  const { order, missing } = useOrder();
  const who = order?.firstName || "Ton enfant";
  return (
    <Shell order={order}>
      {missing ? (
        <Missing />
      ) : !order ? (
        <p className="pw-lead" role="status">
          Chargement…
        </p>
      ) : order.state === "paid" ? (
        <>
          <h1>C’est déjà réglé.</h1>
          <p className="pw-lead">{who} a reçu un e-mail pour ouvrir son espace NextMoov. Merci.</p>
        </>
      ) : order.state === "expired" || !order.url || !order.plan ? (
        <Missing />
      ) : (
        <>
          <h1>
            {who} veut contacter {order.club ? order.club.name : "un club"}.
          </h1>
          {order.role && <p className="pw-count">Contact visé : {order.role}</p>}
          <p className="pw-lead">
            NextMoov donne aux jeunes joueurs le contact direct des personnes qui recrutent dans les clubs.{" "}
            {who} recevra l’e-mail ou le téléphone du club, et écrira lui-même son message.
          </p>
          <div className="pw-bill">
            {order.club && <Crest club={order.club} />}
            <p>
              <strong>Abonnement {plans[order.plan].name}</strong>
              <span>
                Le contact demandé, puis {reachText(order.moves ?? 0)} autres contacts de clubs chaque mois
              </span>
            </p>
            <b>
              {formatPrice(order.priceCents ?? 0)}
              <small>par mois</small>
            </b>
          </div>
          <ul className="pw-recap">
            {[
              "Paiement mensuel, prélevé chaque mois jusqu’à résiliation",
              "Sans engagement : résiliable à tout moment",
              "Aucun compte à créer de ton côté",
            ].map((line) => (
              <li key={line}>
                <Check size={16} aria-hidden="true" />
                {line}
              </li>
            ))}
          </ul>
          <a className="pw-cta" href={order.url}>
            Payer {formatPrice(order.priceCents ?? 0)} par mois
            <ArrowRight size={20} aria-hidden="true" />
          </a>
          <p className="pw-fine">
            En payant, vous confirmez être le parent ou le représentant légal de {who} et l’autorisez à utiliser
            NextMoov, selon nos <a href="/conditions/">conditions</a> et notre{" "}
            <a href="/confidentialite/">politique de confidentialité</a>. Paiement sécurisé par Stripe. NextMoov ne
            garantit ni réponse du club ni signature.
          </p>
        </>
      )}
    </Shell>
  );
}

/** After payment: the player's space opens from a link sent to their own e-mail. */
export function WelcomePage() {
  const { order, missing, id } = useOrder();
  const [sent, setSent] = useState<{ sent: boolean; email: string } | null>(null);
  const [again, setAgain] = useState(false);
  const send = (s: string) =>
    fetch("/api/path/order/", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ s }),
    })
      .then(async (res) => res.ok && setSent((await res.json()) as { sent: boolean; email: string }))
      .catch(() => {});
  useEffect(() => {
    if (order?.state === "paid" && id) void send(id);
  }, [order?.state, id]);
  const parent = order?.payer === "parent";
  const who = order?.firstName || "Ton enfant";
  return (
    <Shell order={order}>
      {missing ? (
        <Missing />
      ) : !order ? (
        <p className="pw-lead" role="status">
          Chargement…
        </p>
      ) : order.state !== "paid" ? (
        <>
          <h1>Le paiement n’est pas terminé.</h1>
          <p className="pw-lead">Rien n’a été débité. Tu peux reprendre où tu en étais.</p>
          <a className="pw-cta" href={parent ? `/parent/?s=${id}` : "/decouvrir/"}>
            Reprendre
          </a>
        </>
      ) : (
        <>
          <span className="pw-done" aria-hidden="true">
            <Check size={28} />
          </span>
          <h1>{parent ? "Merci, c’est réglé." : "C’est payé. Bienvenue."}</h1>
          <p className="pw-lead">
            {sent?.sent
              ? parent
                ? `${who} vient de recevoir un e-mail (${sent.email}) avec le lien qui ouvre son espace.`
                : `On vient de t’envoyer un e-mail (${sent.email}). Ouvre-le et touche le lien : ton espace s’ouvre, avec ton contact et tes Moves.`
              : sent
                ? "L’e-mail d’accès n’a pas pu partir pour l’instant. Réessaie dans une minute avec le bouton ci-dessous."
                : "On prépare l’e-mail d’accès…"}
          </p>
          {order.club && (
            <div className="pw-bill">
              <Crest club={order.club} />
              <p>
                <strong>{order.role || "Ton contact"}</strong>
                <span>{order.club.name} · déjà débloqué dans l’espace</span>
              </p>
            </div>
          )}
          <button
            className="pw-ghost is-full"
            onClick={() => {
              setAgain(true);
              void send(id);
            }}
          >
            Renvoyer l’e-mail
          </button>
          <p className="pw-fine" role="status">
            {again ? "Demande envoyée. Pense à regarder dans les courriers indésirables." : "Pas reçu ? Regarde dans les courriers indésirables."}
          </p>
        </>
      )}
    </Shell>
  );
}
