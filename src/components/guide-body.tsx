"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowRight, LockKeyhole } from "lucide-react";
import { expireSession, storedUser } from "@/lib/account";
import { getSupabase } from "@/lib/supabase";

type Loaded =
  | { state: "loading" }
  | { state: "locked" }
  | { state: "error" }
  | { state: "ready"; paragraphs: string[] };

/**
 * Guide text is fetched from the server and shown only to Medium and Premium
 * players. `children` (the completion button) renders only once this guide's
 * own fetch succeeded, so it can never grant XP without the right to read.
 */
export function GuideBody({
  id,
  onLocked,
  children,
}: {
  id: string;
  onLocked: () => void;
  children?: ReactNode;
}) {
  // undefined: session not known yet; null: signed out.
  const [userId, setUserId] = useState<string | null | undefined>(undefined);
  // Not a dependency of the read: an hourly refresh must not reload the text.
  const token = useRef<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [loaded, setLoaded] = useState<Loaded>({ state: "loading" });

  useEffect(() => {
    const client = getSupabase();
    if (!client) {
      setUserId(null);
      return;
    }
    const { data } = client.auth.onAuthStateChange((_event, session) => {
      token.current = session?.access_token ?? null;
      setUserId(session?.user.id ?? null);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (userId === undefined) return;
    let active = true;
    // A kept session without a token is a network failure, not a missing right.
    setLoaded(
      userId
        ? { state: "loading" }
        : storedUser()
          ? { state: "error" }
          : { state: "locked" },
    );
    if (!userId) return;
    fetch(`/api/guides/${encodeURIComponent(id)}`, {
      headers: { authorization: `Bearer ${token.current}` },
    })
      .then(async (res) => {
        if (!active) return;
        if (res.status === 401) return void expireSession();
        if (res.status === 403) return setLoaded({ state: "locked" });
        if (!res.ok) return setLoaded({ state: "error" });
        const body = (await res.json()) as { paragraphs?: unknown };
        if (!active) return;
        setLoaded(
          Array.isArray(body.paragraphs)
            ? { state: "ready", paragraphs: body.paragraphs as string[] }
            : { state: "error" },
        );
      })
      .catch(() => active && setLoaded({ state: "error" }));
    return () => {
      active = false;
    };
  }, [id, userId, retry]);

  if (loaded.state === "loading") return <p className="muted">Chargement…</p>;
  if (loaded.state === "error")
    return (
      <p className="muted">
        Le guide n’a pas pu être chargé.{" "}
        <button className="text-button" onClick={() => setRetry((n) => n + 1)}>
          Réessayer
        </button>
      </p>
    );
  if (loaded.state === "locked")
    return (
      <div className="guide-lock">
        <LockKeyhole size={20} aria-hidden="true" />
        <p>La suite est réservée aux offres Titulaire et International.</p>
        <button className="text-button" onClick={onLocked}>
          Voir les offres
          <ArrowRight size={16} />
        </button>
      </div>
    );
  return (
    <>
      {loaded.paragraphs.map((text, i) => (
        <p key={text}>
          <span className="paragraph-number">0{i + 1}</span>
          {text}
        </p>
      ))}
      {children}
    </>
  );
}
