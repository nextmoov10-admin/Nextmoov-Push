"use client";
import { useEffect, useRef, useState } from "react";
import { Check, Coins, Mail, MessageSquare, Pause, Phone, Play, Search } from "lucide-react";

export type DemoClub = {
  id: string;
  name: string;
  place: string;
  logo?: string;
  initials: string;
};
export type DemoContact = { id: string; role: string; cost: number; phone: boolean };

const STEPS = [
  { label: "Choisis", ms: 5600 },
  { label: "Débloque", ms: 5200 },
  { label: "Agis", ms: 6800 },
];
const START_BALANCE = 20;
const MESSAGE =
  "Bonjour, je suis milieu central, 17 ans. Je cherche un club pour la saison prochaine. Puis-je vous envoyer mon profil ?";

function Crest({ club }: { club: DemoClub }) {
  return (
    <span className={`demo-crest ${club.logo ? "has-logo" : ""}`}>
      {club.logo ? <img src={club.logo} alt="" width={64} height={64} /> : club.initials}
    </span>
  );
}

/**
 * A real miniature of the product, drawn in HTML so it stays sharp at every width.
 * It uses real clubs and prices and never shows a real coordinate.
 */
export function LandingDemo({
  club,
  others,
  staff,
}: {
  club: DemoClub;
  others: DemoClub[];
  staff: DemoContact[];
}) {
  const [step, setStep] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [still, setStill] = useState(false);
  const [onScreen, setOnScreen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => setStill(reduced.matches);
    apply();
    reduced.addEventListener("change", apply);
    const seen = new IntersectionObserver(([e]) => setOnScreen(e.isIntersecting), {
      threshold: 0.2,
    });
    if (root.current) seen.observe(root.current);
    return () => {
      reduced.removeEventListener("change", apply);
      seen.disconnect();
    };
  }, []);

  const running = playing && onScreen && !still;
  useEffect(() => {
    if (!running) return;
    let last = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      // A throttled background tab must not jump over a scene.
      const delta = Math.min(now - last, 200);
      last = now;
      setElapsed((value) => {
        if (value + delta < STEPS[step].ms) return value + delta;
        setStep((current) => (current + 1) % STEPS.length);
        return 0;
      });
    }, 50);
    return () => window.clearInterval(timer);
  }, [running, step]);

  // Without motion each scene is shown finished.
  const t = still ? Number.POSITIVE_INFINITY : elapsed;
  const target = staff.find((c) => c.cost > 0) ?? staff[0];
  const query = club.name.slice(0, Math.max(0, Math.floor((t - 500) / 110)));
  const searched = t > 500 + club.name.length * 110;
  const pointing = t > 3000;
  const pressed = t > 3900 && t < 4250;
  const unlocked = step === 2 || (step === 1 && t > 2900);
  const balance = unlocked ? START_BALANCE - target.cost : START_BALANCE;
  const typed = MESSAGE.slice(0, Math.max(0, Math.floor((t - 900) / 34)));

  return (
    <div className="demo" ref={root}>
      <div className="demo-window">
        <div className="demo-bar" aria-hidden="true">
          <i />
          <i />
          <i />
          <span>nextmoov.fr</span>
          <b>
            <Coins size={13} />
            <em key={balance}>{balance}</em> Moves
          </b>
        </div>
        <div
          className="demo-stage"
          role="img"
          aria-label="Démonstration : chercher un club, débloquer le contact d’un responsable, puis préparer son message."
        >
          {step === 0 && (
            <div className="demo-scene" key="choose">
              <div className={`demo-search ${query ? "is-on" : ""}`}>
                <Search size={15} />
                <span>{query || "Club, ville, région…"}</span>
                {query && !searched && <i className="demo-caret" />}
              </div>
              <div className="demo-clubs">
                {[others[0], club, ...others.slice(1)].filter(Boolean).map((item) => {
                  const hit = item.id === club.id;
                  return (
                    <div
                      key={item.id}
                      className={`demo-club ${searched && !hit ? "is-dim" : ""} ${
                        searched && hit ? "is-hit" : ""
                      } ${hit && pressed ? "is-pressed" : ""}`}
                    >
                      <Crest club={item} />
                      <span>
                        <strong>{item.name}</strong>
                        <small>{item.place}</small>
                      </span>
                      {hit && !still && (
                        <i className={`demo-cursor ${pointing ? "is-there" : ""}`} />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
          {step === 1 && (
            <div className="demo-scene" key="unlock">
              <div className="demo-club-head">
                <Crest club={club} />
                <span>
                  <strong>{club.name}</strong>
                  <small>{club.place}</small>
                </span>
              </div>
              <div className="demo-contacts">
                {staff.slice(0, 3).map((contact) => {
                  const isTarget = contact.id === target.id;
                  const open = isTarget && unlocked;
                  return (
                    <div key={contact.id} className={`demo-contact ${open ? "is-open" : ""}`}>
                      <span className="demo-channel">
                        {contact.phone ? <Phone size={15} /> : <Mail size={15} />}
                      </span>
                      <span className="demo-contact-text">
                        <strong>{contact.role}</strong>
                        <small>{contact.phone ? "Téléphone" : "E-mail"}</small>
                      </span>
                      {open ? (
                        <span className="demo-done">
                          <Check size={14} /> Débloqué
                        </span>
                      ) : (
                        <span
                          className={`demo-unlock ${isTarget && t > 2500 ? "is-pressed" : ""}`}
                        >
                          {contact.cost === 0
                            ? "Gratuit"
                            : `${contact.cost} Move${contact.cost > 1 ? "s" : ""}`}
                          {isTarget && !still && (
                            <i className={`demo-cursor ${t > 1500 ? "is-there" : ""}`} />
                          )}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
          {step === 2 && (
            <div className="demo-scene demo-act" key="act">
              <div className="demo-revealed">
                <span className="demo-done">
                  <Check size={14} /> Contact débloqué
                </span>
                <strong>{target.role}</strong>
                <small>{club.name}</small>
                <p className="demo-mask" aria-hidden="true">
                  {target.phone ? <Phone size={15} /> : <Mail size={15} />}
                  <span>{target.phone ? "•• •• •• •• ••" : "•••••••@••••••"}</span>
                </p>
              </div>
              <div className="demo-message">
                <span className="demo-message-title">
                  <MessageSquare size={14} /> Ton premier message
                </span>
                <p>
                  {typed}
                  {typed.length < MESSAGE.length && !still && <i className="demo-caret" />}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
      <div className="demo-steps">
        {STEPS.map((item, index) => (
          <button
            key={item.label}
            type="button"
            aria-pressed={step === index}
            onClick={() => {
              setStep(index);
              setElapsed(0);
            }}
          >
            <span>
              {index + 1}. {item.label}
            </span>
            <i aria-hidden="true">
              <b
                style={{
                  transform: `scaleX(${step === index ? (still ? 1 : elapsed / item.ms) : 0})`,
                }}
              />
            </i>
          </button>
        ))}
        {!still && (
          <button
            type="button"
            className="demo-toggle"
            aria-label={playing ? "Mettre la démonstration en pause" : "Relancer la démonstration"}
            onClick={() => setPlaying((value) => !value)}
          >
            {playing ? <Pause size={14} /> : <Play size={14} />}
          </button>
        )}
      </div>
    </div>
  );
}
