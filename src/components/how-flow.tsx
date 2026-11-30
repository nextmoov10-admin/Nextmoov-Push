"use client";
import { Check, Lock } from "lucide-react";
import { useEffect, useRef, useState } from "react";

type FlowClub = {
  id: string;
  name: string;
  region: string;
  logo?: string;
  initials: string;
};

/** How long the demonstration stays on a step before moving to the next. */
const STEP_MS = 5200;

function Crest({ club, big = false }: { club: FlowClub; big?: boolean }) {
  return (
    <span className={`sp-flow-crest ${big ? "is-big" : ""}`}>
      {club.logo ? (
        <img src={club.logo} width={96} height={96} loading="lazy" alt="" />
      ) : (
        <b>{club.initials}</b>
      )}
    </span>
  );
}

/**
 * The three steps, with a demonstration that plays the one being read. It moves on by itself
 * while it is on screen, until the reader picks a step. Every word is in the page without it.
 */
export function HowFlow({
  steps,
  shots,
  list,
  club,
  roles,
  count,
  head,
  foot,
}: {
  steps: { title: string; text: string }[];
  /** File names of the app screens shown in the phone, one per step. */
  shots: string[];
  list: FlowClub[];
  club: FlowClub;
  roles: string[];
  count: number;
  head: React.ReactNode;
  foot: React.ReactNode;
}) {
  const [active, setActive] = useState(0);
  const [auto, setAuto] = useState(false);
  const [seen, setSeen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const picked = useRef(false);

  useEffect(() => {
    const el = root.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches)
      return;
    const watch = new IntersectionObserver(
      ([entry]) => {
        setSeen(entry.isIntersecting);
        setAuto(entry.isIntersecting && !picked.current);
      },
      { threshold: 0.35 },
    );
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  useEffect(() => {
    if (!auto) return;
    const timer = window.setTimeout(
      () => setActive((i) => (i + 1) % steps.length),
      STEP_MS,
    );
    return () => clearTimeout(timer);
  }, [auto, active, steps.length]);

  const pick = (i: number) => {
    picked.current = true;
    setAuto(false);
    setActive(i);
  };

  return (
    <div
      ref={root}
      className={`sp-flow-grid ${auto ? "is-auto" : ""} ${seen ? "is-seen" : ""}`}
      style={{ "--step": `${STEP_MS}ms` } as React.CSSProperties}
    >
      {head}
      <ol className="sp-flow-steps">
        {steps.map((step, i) => (
          <li
            key={step.title}
            className={i === active ? "is-on" : ""}
            onClick={() => pick(i)}
          >
            <span className="sp-flow-num" aria-hidden="true">
              0{i + 1}
            </span>
            <div>
              <h3>
                <button
                  type="button"
                  aria-current={i === active ? "step" : undefined}
                  onClick={() => pick(i)}
                >
                  {step.title}
                </button>
              </h3>
              <p>{step.text}</p>
            </div>
            <i className="sp-flow-rail" aria-hidden="true" />
          </li>
        ))}
      </ol>
      {foot}

      <div className="sp-flow-stage" aria-hidden="true">

        <div className="sp-flow-phone">
          <i className="sp-flow-island" />
          <div className="sp-flow-device">
            {shots.map((shot, i) => (
              // Real screens of the app, one per step.
              <img
                key={shot}
                className={`sp-flow-shot ${active === i ? "is-on" : ""}`}
                src={`/images/vente/${shot}.webp`}
                width={600}
                height={1298}
                alt=""
                loading="lazy"
              />
            ))}
          </div>
        </div>

        {/* What floats round the phone, one set per step. */}
        <div className={`sp-flow-sats ${active === 0 ? "is-on" : ""}`}>
          {list[1] && <Crest club={list[1]} big />}
          {list[3] && <Crest club={list[3]} big />}
          <span className="sp-flow-chip">
            <b>{count}</b> clubs
          </span>
        </div>
        <div className={`sp-flow-sats ${active === 1 ? "is-on" : ""}`}>
          <Crest club={club} big />
          <span className="sp-flow-chip">
            <i>
              <Lock size={13} />
            </i>
            {roles.length} contacts à débloquer
          </span>
        </div>
        <div className={`sp-flow-sats ${active === 2 ? "is-on" : ""}`}>
          <img
            className="sp-flow-coin"
            src="/images/vente/moves.webp"
            width={900}
            height={602}
            alt=""
            loading="lazy"
          />
          <span className="sp-flow-chip is-done">
            <i>
              <Check size={13} />
            </i>
            1 Move utilisé
          </span>
        </div>
      </div>
    </div>
  );
}
