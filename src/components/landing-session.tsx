"use client";

import { useEffect, useState } from "react";
import { storedUser } from "@/lib/stored-user";

const SECTIONS = ["#comment", "#fonctionnalites", "#clubs", "#temoignages", "#fondateurs", "#tarifs", "#faq"];

/** Old links to the app (/#network, /?paiement=ok) keep working. */
export function LandingRedirect() {
  useEffect(() => {
    const { hash, search } = window.location;
    const toApp =
      new URLSearchParams(search).has("paiement") ||
      (hash.length > 1 && !SECTIONS.includes(hash));
    if (toApp) window.location.replace(`/app/${search}${hash}`);
  }, []);
  return null;
}

export function LandingAccount() {
  const [known, setKnown] = useState(false);
  useEffect(() => setKnown(storedUser() !== null), []);
  return known ? (
    <a className="lp-link" href="/app/">
      Mon espace
    </a>
  ) : (
    <a className="lp-link" href="/connexion/?mode=connexion">
      Se connecter
    </a>
  );
}
