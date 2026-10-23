"use client";
import { useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  CheckCheck,
  LockKeyhole,
  Mail,
  Phone,
} from "lucide-react";
import type { Contact } from "@/lib/catalogue";
import { contactChannel, contactTier } from "@/lib/network";
import { Credit } from "./ui";
import { NextMoveMascot } from "./next-move-mascot";

export function ContactDetail({
  contact: c,
  unlocked,
  balance,
  onUnlock,
  onJourney,
  onGuide,
  onWallet,
}: {
  contact: Contact;
  unlocked: boolean;
  balance: number;
  onUnlock: () => void;
  onJourney: () => void;
  onGuide: () => void;
  onWallet: () => void;
}) {
  const [revealing, setRevealing] = useState(false);
  return (
    <div className={`contact-detail tier-${c.tier}`}>
      <div className="contact-detail-top">
        <div className="contact-detail-portrait">
          <NextMoveMascot role={c.character} />
          <span aria-hidden="true">NM / CONNECTIONS</span>
        </div>
        <div>
          <span className="connection-access">{contactTier(c.tier).label}</span>
          <h2>{c.role}</h2>
          <p>{c.region}</p>
          <span className="detail-channel">
            {c.channel === "phone" ? <Phone size={14} /> : <Mail size={14} />}
            {contactChannel(c)}
          </span>
        </div>
      </div>
      <div className="contact-detail-body">
        <div className="contact-criteria">
          <div>
            <small>CATÉGORIE</small>
            <strong>{c.category}</strong>
          </div>
          <div>
            <small>NIVEAU</small>
            <strong>{c.level}</strong>
          </div>
          <div>
            <small>ACCÈS</small>
            <strong>{contactChannel(c)}</strong>
          </div>
        </div>
        {unlocked ? (
          <div className={`contact-unlocked ${revealing ? "is-new" : ""}`}>
            <div className="connection-success" role="status">
              <CheckCheck size={18} />
              <strong>Contact fictif débloqué</strong>
            </div>
            <div className="contact-reveal">
              <span className="eyebrow">TA NOUVELLE CONNEXION</span>
              <h3>{c.role}</h3>
              <p>Club de démonstration · {c.region}</p>
              <div className="contact-coordinate">
                {c.channel === "phone" ? (
                  <Phone size={18} />
                ) : (
                  <Mail size={18} />
                )}
                <strong>
                  {c.channel === "phone"
                    ? "00 00 00 00 00"
                    : `contact.${c.id.replace("contact-", "")}@example.com`}
                </strong>
              </div>
              <small>
                Coordonnées fictives et non utilisables pour contacter un club.
              </small>
            </div>
            <p className="contact-kept">
              <Check size={14} />
              Conservé dans tes démarches. Aucun nouveau débit pour le
              consulter.
            </p>
            <button className="button primary full" onClick={onJourney}>
              Retrouver dans mes démarches <ArrowRight size={16} />
            </button>
            <button className="text-button" onClick={onGuide}>
              Préparer mon premier message <ArrowUpRight size={15} />
            </button>
          </div>
        ) : (
          <>
            <div className="contact-sealed">
              <LockKeyhole size={20} />
              <div>
                <strong>Ton interlocuteur est choisi.</strong>
                <p>
                  Le déblocage révèle les coordonnées de cette carte. Sa
                  fonction, sa région et son niveau restent ceux affichés ici.
                </p>
              </div>
            </div>
            <p className="contact-detail-disclaimer">
              Ce contact peut être accessible à d’autres joueurs. Il ne garantit
              pas un recrutement en cours ou une réponse. La mascotte représente
              le rôle de ton interlocuteur.
            </p>
            <div className="modal-actions">
              <div>
                {c.cost === 0 ? (
                  <strong className="connection-free">Gratuit · 0 Move</strong>
                ) : (
                  <Credit amount={c.cost} />
                )}
                <small>Solde démo : {balance} Moves</small>
              </div>
              <button
                className="button primary"
                disabled={balance < c.cost}
                onClick={() => {
                  setRevealing(true);
                  onUnlock();
                }}
              >
                Tester le déblocage <ArrowUpRight size={17} />
              </button>
            </div>
            {balance < c.cost && (
              <>
                <p className="contact-insufficient" role="status">
                  Il te manque {c.cost - balance} Moves de démonstration.
                </p>
                <button className="text-button" onClick={onWallet}>
                  Recharger mon solde démo <ArrowRight size={15} />
                </button>
              </>
            )}
            <p className="contact-simulation">
              Démonstration · aucun paiement réel ni prise de contact.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
