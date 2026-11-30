"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { ArrowRight, X } from "lucide-react";
import { MoveCoin } from "./move-coin";
export function IconBadge({
  children,
  tone = "mint",
}: {
  children: ReactNode;
  tone?: string;
}) {
  return <span className={`icon-badge ${tone}`}>{children}</span>;
}
export function Credit({ amount }: { amount: number }) {
  return (
    <span className="credit-value">
      <MoveCoin size={15} />
      {amount}
      <span>{amount > 1 ? "Moves" : "Move"}</span>
    </span>
  );
}
export function Badge({
  children,
  color = "neutral",
}: {
  children: ReactNode;
  color?: string;
}) {
  return <span className={`badge ${color}`}>{children}</span>;
}
export function Modal({
  children,
  title,
  onClose,
  wide = false,
  className = "",
  locked = false,
}: {
  children: ReactNode;
  title: string;
  onClose: () => void;
  wide?: boolean;
  className?: string;
  /** A request is running: nothing may close the window. */
  locked?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    // Closing brings keyboard and screen reader users back where they were.
    const opener = document.activeElement;
    el?.showModal();
    const prior = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prior;
      el?.close();
      if (opener instanceof HTMLElement && opener.isConnected)
        opener.focus({ preventScroll: true });
    };
  }, []);
  useEffect(() => {
    if (!locked) return;
    // A repeated Esc skips the cancel event; focus may have left with a disabled button.
    const hold = (e: KeyboardEvent) => {
      if (e.key === "Escape") e.preventDefault();
    };
    document.addEventListener("keydown", hold, true);
    return () => document.removeEventListener("keydown", hold, true);
  }, [locked]);
  return (
    <dialog
      ref={ref}
      className={`modal ${wide ? "wide" : ""} ${className}`}
      aria-label={title}
      onCancel={(e) => {
        if (locked) e.preventDefault();
        else onClose();
      }}
      onClick={(e) => {
        if (!locked && e.target === e.currentTarget) {
          const r = e.currentTarget.getBoundingClientRect();
          if (
            e.clientX < r.left ||
            e.clientX > r.right ||
            e.clientY < r.top ||
            e.clientY > r.bottom
          )
            onClose();
        }
      }}
    >
      <button
        className="icon-button modal-close"
        aria-label="Fermer"
        disabled={locked}
        onClick={onClose}
      >
        <X size={20} />
      </button>
      {children}
    </dialog>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  action,
  onAction,
}: {
  eyebrow?: string;
  title: string;
  action?: string;
  onAction?: () => void;
}) {
  return (
    <div className="section-heading">
      <div>
        {eyebrow && <span className="eyebrow">{eyebrow}</span>}
        <h2>{title}</h2>
      </div>
      {action && (
        <button className="text-button" onClick={onAction}>
          {action}
          <ArrowRight size={16} />
        </button>
      )}
    </div>
  );
}

export function Empty({
  icon,
  title,
  text,
  action,
  onAction,
}: {
  icon: ReactNode;
  title: string;
  text?: string;
  action: string;
  onAction: () => void;
}) {
  return (
    <div className="empty-state">
      <IconBadge>{icon}</IconBadge>
      <h3>{title}</h3>
      {text && <p>{text}</p>}
      <button className="button secondary" onClick={onAction}>
        {action}
        <ArrowRight size={16} />
      </button>
    </div>
  );
}
