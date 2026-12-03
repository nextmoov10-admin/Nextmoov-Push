"use client";

import { cachedPrefill, readAttrib } from "@/lib/attribution";
import { ArrowRight, Check, Copy, MessageCircle, Share2, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { getSupabase } from "@/lib/supabase";
import type { Club, Contact } from "@/lib/catalogue";
import { clubPlace } from "@/lib/network";
import { reachText } from "@/lib/plan-reach";
import { CONTACT_MOVES, formatPrice, plans, type PlanId } from "@/lib/plans";
import { Crest } from "./path-finder";
import { say, type Voice } from "@/lib/voice";

const planIds = Object.keys(plans) as PlanId[];
const errorsFor = (voice: Voice): Record<string, string> =>
  voice === "parent"
    ? {
        bad_email: "Vérifiez votre adresse e-mail.",
        bad_name: "Indiquez votre prénom.",
        too_many: "Trop d’essais. Patientez un peu avant de réessayer.",
        payment_unavailable: "Le paiement ne répond pas. Réessayez dans un instant.",
        network: "Connexion impossible. Vérifiez votre réseau et réessayez.",
      }
    : {
        bad_email: "Vérifie ton adresse e-mail.",
        bad_name: "Indique ton prénom : il apparaît dans le message à tes parents.",
        too_many: "Trop d’essais. Patiente un peu avant de réessayer.",
        payment_unavailable: "Le paiement ne répond pas. Réessaie dans un instant.",
        network: "Connexion impossible. Vérifie ton réseau et réessaie.",
      };

/** Last step: the subscription, paid by the player or sent to a parent. No account is asked. */
export function PathAccess({ club, contact, voice = "player" }: { club: Club; contact: Contact; voice?: Voice }) {
  const errors = errorsFor(voice);
  // A parent pays for their son here: « ask my parents » has no sense for them.
  const parent = voice === "parent";
  const [plan, setPlan] = useState<PlanId>("medium");
  const [firstName, setFirstName] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState<"" | "self" | "parent">("");
  const [error, setError] = useState("");
  const [exists, setExists] = useState(false);
  const [link, setLink] = useState("");
  const [copied, setCopied] = useState(false);
  // Signed in on the way here (Google, Apple or an e-mail link): the address is known, nothing to type.
  const [token, setToken] = useState("");
  const [known, setKnown] = useState("");
  useEffect(() => {
    // A first name PERFMASTER already gave on the sign-up screen fills the field too.
    const prenom = cachedPrefill()?.prenom;
    if (prenom) setFirstName((current) => current || prenom);
    void getSupabase()
      ?.auth.getSession()
      .then(({ data }) => {
        const session = data.session;
        if (!session?.user.email) return;
        setToken(session.access_token);
        setKnown(session.user.email);
        setEmail(session.user.email);
        const name = (session.user.user_metadata?.given_name ?? session.user.user_metadata?.full_name ?? "") as string;
        if (name) setFirstName((current) => current || name.split(" ")[0].slice(0, 40));
      });
  }, []);

  const order = async (payer: "self" | "parent") => {
    setError("");
    setExists(false);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) return setError(errors.bad_email);
    if (payer === "parent" && firstName.trim().length < 2) return setError(errors.bad_name);
    setBusy(payer);
    try {
      const res = await fetch("/api/path/checkout/", {
        method: "POST",
        headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ email, firstName, plan, payer, club: club.id, contact: contact.id, attrib: readAttrib() }),
        signal: AbortSignal.timeout(30_000),
      });
      const body = (await res.json().catch(() => null)) as { url?: string; parent?: string; error?: string } | null;
      if (res.status === 409) return setExists(true);
      if (!res.ok || !body?.url || !body.parent) return setError(errors[body?.error ?? ""] ?? errors.payment_unavailable);
      if (payer === "self") window.location.assign(body.url);
      else setLink(body.parent);
    } catch {
      setError(errors.network);
    } finally {
      setBusy("");
    }
  };

  const message = `${firstName.trim()} veut contacter ${club.name} (${contact.role}) sur NextMoov. Tu peux régler son abonnement ici : ${link}`;
  const share = async () => {
    try {
      await navigator.share({ text: message });
    } catch {}
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {}
  };

  if (link)
    return (
      <section aria-labelledby="pw-title" className="pw-narrow">
        <h1 id="pw-title">Envoie ce lien à tes parents.</h1>
        <p className="pw-lead">
          Ils paient depuis leur téléphone, sans créer de compte. Dès que c’est fait, tu reçois un e-mail pour
          ouvrir ton espace. Le lien est valable 24 heures.
        </p>
        <p className="pw-message">{message}</p>
        <div className="pw-share">
          <a className="pw-cta" href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer noopener">
            <MessageCircle size={20} aria-hidden="true" />
            Envoyer par WhatsApp
          </a>
          <a className="pw-ghost" href={`sms:?&body=${encodeURIComponent(message)}`}>
            Envoyer par SMS
          </a>
          {typeof navigator !== "undefined" && "share" in navigator && (
            <button className="pw-ghost" onClick={() => void share()}>
              <Share2 size={18} aria-hidden="true" />
              Autre application
            </button>
          )}
          <button className="pw-ghost" onClick={() => void copy()}>
            {copied ? <Check size={18} aria-hidden="true" /> : <Copy size={18} aria-hidden="true" />}
            {copied ? "Lien copié" : "Copier le lien"}
          </button>
        </div>
        <p className="pw-fine" role="status">
          {copied ? "Lien copié dans le presse-papiers." : ""}
        </p>
      </section>
    );

  return (
    <section aria-labelledby="pw-title" className="pw-narrow">
      <div className="pw-target">
        <Crest club={club} />
        <p>
          <small>{say(voice, "Inclus dans ton abonnement", "Inclus dans votre abonnement")}</small>
          <strong>{contact.role}</strong>
          <span>{[club.name, clubPlace(club)].filter(Boolean).join(" · ")}</span>
        </p>
      </div>
      <h1 id="pw-title">Plus qu’une étape.</h1>
      <p className="pw-lead">
        {say(
          voice,
          "Ce contact est compris dans le prix. Ton abonnement te sert ensuite à en débloquer d’autres, chaque mois.",
          "Ce contact est compris dans le prix. Votre abonnement sert ensuite à en débloquer d’autres pour votre fils, chaque mois.",
        )}
      </p>

      <fieldset className="pw-plans">
        <legend className="pw-sr">{say(voice, "Ton abonnement", "Votre abonnement")}</legend>
        {planIds.map((id) => {
          const p = plans[id];
          return (
            <label key={id} className={plan === id ? "is-on" : ""}>
              <input type="radio" name="plan" checked={plan === id} onChange={() => setPlan(id)} />
              <span>
                <strong>
                  {p.name}
                  {id === "medium" && <em>Recommandé</em>}
                </strong>
                <i>Ce contact + {reachText(p.moves)} autres chaque mois</i>
                <small>
                  {p.moves} Moovs par mois
                  {p.lockerAccess ? " · guides du Vestiaire inclus" : ""}
                </small>
              </span>
              {/* Same reading as the sales page: the price of one coach's number first, the month after. */}
              <b>
                {formatPrice(Math.round(p.priceCents / Math.floor(p.moves / CONTACT_MOVES)))}
                <small>par numéro de coach</small>
                <small className="pw-plan-month">{formatPrice(p.priceCents)} / mois</small>
              </b>
            </label>
          );
        })}
      </fieldset>

      <p className="pw-explain">
        <strong>1 Moov = 1 contact débloqué.</strong>{" "}
        {say(voice, "Les Moovs que tu n’utilises pas restent sur ton compte.", "Les Moovs que vous n’utilisez pas restent sur votre compte.")}
      </p>

      <div className="pw-fields">
        <label>
          <span>{say(voice, "Ton prénom", "Votre prénom")}</span>
          <input value={firstName} onChange={(e) => setFirstName(e.target.value)} maxLength={40} autoComplete="given-name" />
        </label>
        {known ? (
          <p className="pf-known">
            <span>{say(voice, "Ton compte", "Votre compte")}</span>
            <strong>{known}</strong>
          </p>
        ) : (
        <label>
          <span>{say(voice, "Ton e-mail", "Votre e-mail")}</span>
          <input
            type="email"
            inputMode="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            maxLength={160}
            autoComplete="email"
            placeholder={say(voice, "pour recevoir ton accès", "pour recevoir votre accès")}
          />
        </label>
        )}
      </div>

      {error && (
        <p className="pw-error" role="alert">
          {error}
        </p>
      )}
      {exists && (
        <p className="pw-error" role="alert">
          {known ? (
            <>
              {say(voice, "Tu as déjà un abonnement.", "Vous avez déjà un abonnement.")}{" "}
              <a href="/app/">{say(voice, "Ouvre ton espace.", "Ouvrez votre espace.")}</a>
            </>
          ) : (
            <>
              Un compte existe déjà avec cette adresse.{" "}
              <a href={`/connexion/?mode=connexion&offre=${plan}`}>
                {say(voice, "Connecte-toi pour prendre l’abonnement.", "Connectez-vous pour prendre l’abonnement.")}
              </a>
            </>
          )}
        </p>
      )}

      <button className="pw-cta" disabled={Boolean(busy)} onClick={() => void order("self")}>
        {busy === "self" ? "Ouverture du paiement…" : `Payer ${formatPrice(plans[plan].priceCents)} par mois`}
        <ArrowRight size={20} aria-hidden="true" />
      </button>
      <p className="pw-fine">
        {parent
          ? "Sans engagement, résiliable à tout moment : "
          : "Sans engagement, résiliable à tout moment. Payer soi-même est réservé aux 18 ans et plus : "}
        <a href="/conditions/">conditions</a>.
      </p>

      {!parent && (
        <>
          <div className="pw-or">
            <span>ou</span>
          </div>
          <button className="pw-ghost is-full" disabled={Boolean(busy)} onClick={() => void order("parent")}>
            <Users size={18} aria-hidden="true" />
            {busy === "parent" ? "Préparation du lien…" : "Demander à mes parents"}
          </button>
          <p className="pw-fine">
            Moins de 18 ans ? C’est par ici : tu leur envoies un lien de paiement, ils n’ont aucun compte à créer.
          </p>
        </>
      )}

    </section>
  );
}
