import type { Metadata } from "next";
import { Landing } from "@/components/landing";
import "../landing.css";
import "../sales.css";
import "../legal.css";

/** The sales page as it stood before the light sections of 2026-11-22, kept to compare. */
// The figures of the page follow the catalogue: rebuilt at most every five minutes.
export const revalidate = 300;

export const metadata: Metadata = {
  title: "NextMoov — version précédente de la page de vente",
  robots: { index: false, follow: false },
};

export default function Before() {
  return <Landing classic />;
}
