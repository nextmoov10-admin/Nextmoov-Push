"use client";
import { useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  CheckCheck,
  Mail,
  Phone,
} from "lucide-react";
import { useContactCoordinates, useContactReport } from "@/lib/account";
import type { Contact } from "@/lib/catalogue";
import { clubOf, contactChannel, contactTier } from "@/lib/network";
import { Credit } from "./ui";
import { RoleMark } from "./role-mark";
import { MessageTemplate } from "./message-template";
import type { Profile } from "@/lib/demo";

export function ContactDetail({
  contact: c,
  unlocked,
  fresh = false,
  signedIn = false,
  balance,
  onUnlock,
  onJourney,
  onLocker,
  onWallet,
  profile,
  playerEmail,
}: {
  contact: Contact;
  unlocked: boolean;
  fresh?: boolean;
  signedIn?: boolean;
  /** Null while a signed-in player's balance is unknown. */
  balance: number | null;
  onUnlock: () => void;
  onJourney: () => void;
  onLocker: () => void;
  onWallet: () => void;
  profile: Profile;
  playerEmail?: string;
}) {
  const [revealing, setRevealing] = useState(fresh);
  const { loaded, retry } = useContactCoordinates(c.id, unlocked && signedIn);
  const report = useContactReport(c.id, unlocked && signedIn);
  const [reporting, setReporting] = useState(false);
  const [note, setNote] = useState("");
  // -1 while the balance is unknown: nothing can be bought, nothing is missing.
  const lacking = balance === null ? -1 : Math.max(0, c.cost - balance);
  return (
    <div className={`contact-detail tier-${c.tier}`}>
      <div className="contact-detail-top">
        <RoleMark role={c.character} />
        <div>
          <span className="connection-access">{contactTier(c.tier).label}</span>
          <h2>{c.role}</h2>
          <p>
            {clubOf(c).name} · {c.region}
          </p>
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
          {c.level && (
            <div>
              <small>NIVEAU</small>
              <strong>{c.level}</strong>
            </div>
          )}
          <div>
            <small>ACCÈS</small>
            <strong>{contactChannel(c)}</strong>
          </div>
        </div>
        {unlocked ? (
          <div className={`contact-unlocked ${revealing ? "is-new" : ""}`}>
            <div className="connection-success" role="status">
              <CheckCheck size={18} />
              <strong>
                {signedIn ? "Contact débloqué" : "Déblocage de démonstration"}
              </strong>
            </div>
            <div className="contact-reveal">
              <h3>{c.role}</h3>
              <p>
                {clubOf(c).name} · {c.region}
              </p>
              {!signedIn ? (
                <>
                  <div className="contact-coordinate">
                    {c.channel === "phone" ? (
                      <Phone size={18} />
                    ) : (
                      <Mail size={18} />
                    )}
                    <strong>
                      {c.channel === "phone"
                        ? "•• •• •• •• ••"
                        : "•••••••@•••••"}
                    </strong>
                  </div>
                  <small>Crée ton compte pour voir les coordonnées.</small>
                </>
              ) : loaded.state === "ready" ? (
                <>
                  {loaded.coordinates.name && (
                    <p className="contact-person">{loaded.coordinates.name}</p>
                  )}
                  {loaded.coordinates.phone && (
                    <a
                      className="contact-coordinate"
                      href={`tel:${loaded.coordinates.phone.replaceAll(" ", "")}`}
                    >
                      <Phone size={18} />
                      <strong>{loaded.coordinates.phone}</strong>
                    </a>
                  )}
                  {loaded.coordinates.email && (
                    <a
                      className="contact-coordinate"
                      href={`mailto:${loaded.coordinates.email}`}
                    >
                      <Mail size={18} />
                      <strong>{loaded.coordinates.email}</strong>
                    </a>
                  )}
                  <small>
                    {loaded.coordinates.toVerify
                      ? "Source ancienne ou indirecte : à vérifier."
                      : "Information publique, elle a pu changer."}
                    {/^https?:\/\//.test(loaded.coordinates.source) && (
                      <>
                        {" "}
                        <a
                          href={loaded.coordinates.source}
                          target="_blank"
                          rel="noreferrer noopener"
                        >
                          Voir la source
                        </a>
                      </>
                    )}
                  </small>
                </>
              ) : loaded.state === "error" ? (
                <div className="contact-coordinate" role="alert">
                  <strong>Coordonnées indisponibles.</strong>
                  <button className="text-button" onClick={retry}>
                    Réessayer
                  </button>
                </div>
              ) : (
                <div className="contact-coordinate" role="status">
                  <strong>Chargement…</strong>
                </div>
              )}
            </div>
            <p className="contact-kept">
              <Check size={14} />
              Contact débloqué · accès conservé
            </p>
            <button className="button primary full" onClick={onJourney}>
              Retrouver dans mes démarches <ArrowRight size={16} />
            </button>
            <MessageTemplate
              profile={profile}
              playerEmail={playerEmail}
              coach={loaded.state === "ready" ? loaded.coordinates.name : undefined}
              phone={loaded.state === "ready" ? loaded.coordinates.phone : undefined}
              email={loaded.state === "ready" ? loaded.coordinates.email : undefined}
              fallback={c.channel === "phone" ? "sms" : "email"}
              onLocker={onLocker}
            />
            {signedIn &&
              (report.status ? (
                <p className="contact-report" role="status">
                  {report.status === "pending"
                    ? "Signalement reçu. On vérifie ce contact : s’il n’est plus bon, ton Moov t’est rendu."
                    : report.status === "refunded"
                      ? "Contact vérifié : ton Moov t’a été rendu."
                      : "On a vérifié : ce contact est toujours le bon."}
                </p>
              ) : reporting ? (
                <form
                  className="contact-report"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void report.send(note);
                  }}
                >
                  <label>
                    <span>Que s’est-il passé ? (facultatif)</span>
                    <textarea
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      maxLength={400}
                      rows={2}
                      placeholder="Numéro non attribué, e-mail revenu, personne partie du club…"
                    />
                  </label>
                  {report.failed && <p role="alert">Envoi impossible. Réessaie dans un instant.</p>}
                  <button className="button secondary full" disabled={report.busy}>
                    {report.busy ? "Envoi…" : "Envoyer le signalement"}
                  </button>
                </form>
              ) : (
                <button className="text-button" onClick={() => setReporting(true)}>
                  Ce contact ne répond plus ?
                </button>
              ))}
          </div>
        ) : (
          <>
            <p className="contact-detail-disclaimer">
              Contact non exclusif. Recrutement en cours et réponse non
              garantis.
            </p>
            <div className="modal-actions">
              <div>
                {c.cost === 0 ? (
                  <strong className="connection-free">Gratuit · 0 Moov</strong>
                ) : (
                  <Credit amount={c.cost} />
                )}
                <small>
                  {signedIn ? "Solde" : "Solde démo"} : {balance ?? "—"} Moovs
                </small>
              </div>
              <button
                className="button primary"
                disabled={lacking !== 0}
                onClick={() => {
                  setRevealing(true);
                  onUnlock();
                }}
              >
                {signedIn ? "Débloquer" : "Tester le déblocage"}{" "}
                <ArrowUpRight size={17} />
              </button>
            </div>
            {lacking > 0 && (
              <>
                <p className="contact-insufficient" role="status">
                  Il te manque {lacking} Moov{lacking > 1 ? "s" : ""}
                  {signedIn ? "" : " de démonstration"}.
                </p>
                <button className="text-button" onClick={onWallet}>
                  {signedIn
                    ? "Recharger mes Moovs"
                    : "Recharger mon solde démo"}{" "}
                  <ArrowRight size={15} />
                </button>
              </>
            )}
            {!signedIn && (
              <p className="contact-simulation">
                Démonstration · aucun paiement réel ni prise de contact.
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
