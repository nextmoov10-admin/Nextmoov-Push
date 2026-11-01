"use client";

import { useEffect, useState } from "react";
import { getSupabase } from "@/lib/supabase";

type Loaded =
  | { state: "loading" }
  | { state: "locked" }
  | { state: "ready"; paragraphs: string[] };

/** Guide text is fetched from the server and shown only to Medium and Premium players. */
export function GuideBody({
  id,
  onLocked,
  onReadable,
}: {
  id: string;
  onLocked: () => void;
  onReadable: (readable: boolean) => void;
}) {
  const [loaded, setLoaded] = useState<Loaded>({ state: "loading" });

  useEffect(() => {
    let active = true;
    onReadable(false);
    const done = (next: Loaded) => {
      if (!active) return;
      setLoaded(next);
      onReadable(next.state === "ready");
    };
    (async () => {
      const client = getSupabase();
      const { data } = (await client?.auth.getSession()) ?? { data: null };
      const token = data?.session?.access_token;
      if (!token) return done({ state: "locked" });
      const res = await fetch(`/api/guides/${encodeURIComponent(id)}`, {
        headers: { authorization: `Bearer ${token}` },
      });
      if (!res.ok) return done({ state: "locked" });
      const body = (await res.json()) as { paragraphs?: string[] };
      done(
        Array.isArray(body.paragraphs)
          ? { state: "ready", paragraphs: body.paragraphs }
          : { state: "locked" },
      );
    })().catch(() => done({ state: "locked" }));
    return () => {
      active = false;
    };
    // onReadable is a stable state setter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (loaded.state === "loading") return <p className="muted">Chargement…</p>;
  if (loaded.state === "locked")
    return (
      <p className="muted">
        La suite est réservée aux offres Medium et Premium.{" "}
        <button className="text-button" onClick={onLocked}>
          Voir les offres
        </button>
      </p>
    );
  return (
    <>
      {loaded.paragraphs.map((text, i) => (
        <p key={text}>
          <span className="paragraph-number">0{i + 1}</span>
          {text}
        </p>
      ))}
    </>
  );
}
