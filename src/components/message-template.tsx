"use client";

import { useEffect, useState } from "react";
import { ArrowRight, Check, Copy, Lightbulb } from "lucide-react";
import type { Profile } from "@/lib/demo";
import { messageTemplate, type MessageKind } from "@/lib/message-template";

/** A ready first message under an unlocked contact, and the way to more advice. */
export function MessageTemplate({
  profile,
  playerEmail,
  coach,
  phone,
  email,
  fallback,
  onLocker,
}: {
  profile: Profile;
  playerEmail?: string;
  /** The contact's name, phone and e-mail, when the player can see them. */
  coach?: string;
  phone?: string;
  email?: string;
  /** The channel of the contact while its coordinates are not shown. */
  fallback: MessageKind;
  onLocker: () => void;
}) {
  const kinds: MessageKind[] = phone || email ? [...(phone ? (["sms"] as const) : []), ...(email ? (["email"] as const) : [])] : [fallback];
  const [kind, setKind] = useState<MessageKind>(kinds[0]);
  const shown = kinds.includes(kind) ? kind : kinds[0];
  const built = messageTemplate(shown, profile, { coach, email: playerEmail });
  const [text, setText] = useState(built.text);
  const [copied, setCopied] = useState(false);
  // A new channel or a name that just arrived brings the matching wording.
  useEffect(() => setText(built.text), [built.text]);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2500);
    return () => clearTimeout(timer);
  }, [copied]);
  const missing = /\[[^\]]+\]/.test(text);
  const send =
    shown === "sms"
      ? phone && `sms:${phone.replaceAll(" ", "")}?&body=${encodeURIComponent(text)}`
      : email && `mailto:${email}?subject=${encodeURIComponent(built.subject)}&body=${encodeURIComponent(text)}`;
  return (
    <section className="message-tip" aria-labelledby="message-tip-title">
      <p className="message-tip-kicker">
        <Lightbulb size={15} aria-hidden="true" />
        Astuce
      </p>
      <h3 id="message-tip-title">Ton premier message, prêt à envoyer</h3>
      <p className="message-tip-lead">
        Un modèle rempli avec ton profil. Relis-le{missing ? ", complète ce qui est entre crochets" : ""} et envoie-le.
      </p>
      {kinds.length > 1 && (
        <div className="message-tip-kinds" role="group" aria-label="Type de message">
          {kinds.map((k) => (
            <button key={k} type="button" aria-pressed={shown === k} onClick={() => setKind(k)}>
              {k === "sms" ? "SMS" : "E-mail"}
            </button>
          ))}
        </div>
      )}
      <label className="message-tip-text">
        <span className="message-tip-sr">Ton message ({shown === "sms" ? "SMS" : "e-mail"})</span>
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={12} maxLength={2000} />
      </label>
      <div className="message-tip-actions">
        <button
          type="button"
          className="button secondary"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(text);
              setCopied(true);
            } catch {}
          }}
        >
          {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
          {copied ? "Copié" : "Copier le message"}
        </button>
        {send && (
          <a className="button secondary" href={send}>
            {shown === "sms" ? "Ouvrir dans mes SMS" : "Ouvrir dans mes e-mails"}
          </a>
        )}
      </div>
      <span role="status" className="message-tip-sr">
        {copied ? "Message copié." : ""}
      </span>
      <button type="button" className="message-tip-more" onClick={onLocker}>
        <span>
          <strong>Envie de plus d’astuces ?</strong>
          Relance, appel, essai : tout est dans le Vestiaire.
        </span>
        <ArrowRight size={18} aria-hidden="true" />
      </button>
    </section>
  );
}
