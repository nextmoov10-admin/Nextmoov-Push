"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";

/** How long each message of the top banner stays on screen. */
const STEP_MS = 4500;

/**
 * The green banner above the header: its messages slide in one after the other, like the
 * promo banners of online shops. It stops while the pointer or the keyboard is on it.
 */
export function UrgencyTicker({ messages }: { messages: ReactNode[] }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const count = messages.length;

  useEffect(() => {
    if (paused || count < 2) return;
    const timer = window.setTimeout(() => setIndex((i) => (i + 1) % count), STEP_MS);
    return () => window.clearTimeout(timer);
  }, [index, paused, count]);

  if (count === 0) return null;
  const go = (step: number) => setIndex((i) => (i + step + count) % count);

  return (
    <div
      className="lp-urgency"
      role="region"
      aria-roledescription="carrousel"
      aria-label="Annonces"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      {count > 1 && (
        <button type="button" className="lp-urgency-arrow" aria-label="Annonce précédente" onClick={() => go(-1)}>
          <ChevronLeft size={16} aria-hidden="true" />
        </button>
      )}
      <div className="lp-urgency-track">
        {messages.map((message, i) => (
          <p
            key={i}
            className={`lp-urgency-item${i === index ? " is-active" : i === (index - 1 + count) % count ? " is-leaving" : ""}`}
            aria-hidden={i !== index}
          >
            <span>{message}</span>
          </p>
        ))}
      </div>
      {count > 1 && (
        <button type="button" className="lp-urgency-arrow" aria-label="Annonce suivante" onClick={() => go(1)}>
          <ChevronRight size={16} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
