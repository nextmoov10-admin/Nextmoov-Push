"use client";

import { useRef, useState, type PointerEvent } from "react";
import { ArrowRight, Bookmark, Check, RotateCcw, X } from "lucide-react";
import type { Opportunity } from "@/lib/demo";
import { OpportunityFifaCard, OpportunityPeek } from "./opportunity-fifa-card";

export function OpportunitySwipe({
  items,
  now,
  favorites,
  applications,
  onToggleFavorite,
  onOpen,
  onBuy,
  onFavorites,
}: {
  items: Opportunity[];
  now: number | null;
  favorites: string[];
  applications: string[];
  onToggleFavorite: (id: string) => void;
  onOpen: (id: string) => void;
  onBuy: (id: string) => void;
  onFavorites: () => void;
}) {
  const [history, setHistory] = useState<string[]>([]);
  const [drag, setDrag] = useState(0);
  const [announcement, setAnnouncement] = useState("");
  const gesture = useRef<{
    id: number;
    x: number;
    y: number;
    axis: "x" | "y" | null;
  } | null>(null);
  const suppressClick = useRef(false);
  const decided = useRef<string | null>(null);
  // Bought offers leave the deck: there is nothing left to decide on them.
  const remaining = items.filter(
    (item) => !history.includes(item.id) && !applications.includes(item.id),
  );
  const current = remaining[0];
  const rightPeek = remaining[1];
  const leftPeek = remaining[2] ?? remaining[1];

  function pass() {
    if (!current || decided.current === current.id) return;
    decided.current = current.id;
    setHistory((previous) => [...previous, current.id]);
    setAnnouncement(`${current.club} : opportunité passée.`);
    setDrag(0);
    gesture.current = null;
  }

  function buy() {
    if (!current) return;
    setDrag(0);
    gesture.current = null;
    onBuy(current.id);
  }

  function undo() {
    if (!history.length) return;
    decided.current = null;
    gesture.current = null;
    setDrag(0);
    setHistory((previous) => previous.slice(0, -1));
    setAnnouncement(
      "Dernier choix annulé. L’opportunité est de nouveau affichée.",
    );
  }

  function start(event: PointerEvent<HTMLDivElement>) {
    suppressClick.current = false;
    if (
      !event.isPrimary ||
      event.button !== 0 ||
      (event.target as HTMLElement).closest("button, a, input, select")
    )
      return;
    gesture.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      axis: null,
    };
    if (
      event.currentTarget.hasPointerCapture(event.pointerId) ||
      event.nativeEvent.isTrusted
    )
      event.currentTarget.setPointerCapture(event.pointerId);
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    const start = gesture.current;
    if (!start || start.id !== event.pointerId) return;
    const x = event.clientX - start.x;
    const y = event.clientY - start.y;
    if (!start.axis && Math.max(Math.abs(x), Math.abs(y)) > 10)
      start.axis = Math.abs(x) > Math.abs(y) * 1.2 ? "x" : "y";
    if (start.axis === "x") {
      suppressClick.current = true;
      setDrag(Math.max(-240, Math.min(240, x)));
    }
  }

  function finish(event: PointerEvent<HTMLDivElement>) {
    const start = gesture.current;
    if (!start || start.id !== event.pointerId) return;
    const distance = event.clientX - start.x;
    const threshold = Math.min(100, event.currentTarget.clientWidth * 0.24);
    const decided = start.axis === "x" && Math.abs(distance) >= threshold;
    gesture.current = null;
    setDrag(0);
    if (decided) {
      if (distance > 0) buy();
      else pass();
    }
  }

  return (
    <section
      className="opportunity-swipe"
      aria-label="Découvrir les opportunités une par une"
    >
      <h2 className="visually-hidden">L’opportunité à découvrir</h2>
      <div className="swipe-caption">
        <span>← NON</span>
        <span>CANDIDATER →</span>
      </div>
      <div className={`swipe-stack ${current ? "" : "is-finished"}`}>
        {leftPeek && <OpportunityPeek opp={leftPeek} side="left" />}
        {rightPeek && <OpportunityPeek opp={rightPeek} side="right" />}
        {current ? (
          <div
            key={current.id}
            className={`swipe-surface ${drag ? "is-dragging" : ""}`}
            style={{
              transform: `translateX(${drag}px) rotate(${drag / 28}deg)`,
            }}
            onPointerDown={start}
            onPointerMove={move}
            onPointerUp={finish}
            onPointerCancel={() => {
              gesture.current = null;
              setDrag(0);
            }}
            onLostPointerCapture={() => {
              gesture.current = null;
              setDrag(0);
            }}
            onDragStart={(event) => event.preventDefault()}
            onClickCapture={(event) => {
              if (suppressClick.current && event.detail > 0) {
                event.preventDefault();
                event.stopPropagation();
                suppressClick.current = false;
              }
            }}
          >
            <OpportunityFifaCard
              opp={current}
              now={now}
              saved={favorites.includes(current.id)}
              onSave={() => onToggleFavorite(current.id)}
              onOpen={() => onOpen(current.id)}
            />
            {Math.abs(drag) > 12 && (
              <span
                aria-hidden="true"
                className={`swipe-stamp ${drag > 0 ? "keep" : "pass"}`}
                style={{ opacity: Math.min(1, Math.abs(drag) / 90) }}
              >
                {drag > 0 ? "CANDIDATER" : "NON"}
              </span>
            )}
          </div>
        ) : (
          <div className="swipe-complete">
            <span className="swipe-complete-icon">
              <Check size={30} />
            </span>
            <span className="eyebrow">SÉLECTION TERMINÉE</span>
            <h2>À toi de jouer.</h2>
            <p>
              Retrouve les opportunités que tu as gardées et candidate quand tu
              es prêt.
            </p>
            <button className="button primary" onClick={onFavorites}>
              <Bookmark size={17} />
              Voir mes favoris
            </button>
            <button
              className="text-button"
              onClick={() => {
                setHistory([]);
                decided.current = null;
                setAnnouncement(
                  "Toutes les opportunités sont de nouveau disponibles.",
                );
              }}
            >
              <RotateCcw size={15} />
              Revoir les opportunités
            </button>
          </div>
        )}
      </div>
      <div className="swipe-controls">
        <button
          className="swipe-choice pass"
          disabled={!current}
          onClick={pass}
        >
          <X size={20} />
          <span>Non</span>
        </button>
        <button
          className="swipe-undo"
          disabled={!history.length}
          onClick={undo}
          aria-label="Annuler le dernier choix"
          title="Annuler le dernier choix"
        >
          <RotateCcw size={19} />
        </button>
        <button className="swipe-choice keep" disabled={!current} onClick={buy}>
          <span>Candidater</span>
          <ArrowRight size={19} />
        </button>
      </div>
      <span className="swipe-live" role="status" aria-live="polite">
        {announcement}{" "}
        {current ? `Opportunité : ${current.title}.` : "Fin de la sélection."}
      </span>
    </section>
  );
}
