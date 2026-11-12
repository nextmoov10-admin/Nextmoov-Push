import type { Metadata } from "next";
import { Landing } from "@/components/landing";
import "./landing.css";

export const metadata: Metadata = {
  title: "NEXT MOVE — Ne laisse plus ton avenir au hasard",
  description:
    "Choisis ton club, débloque le bon contact et appelle. Arrête d’attendre qu’un recruteur tombe sur toi.",
};

export default function Home() {
  return <Landing />;
}
