import type { Metadata } from "next";
import { WelcomePage } from "@/components/path-order";
import "../landing.css";
import "../decouvrir/path.css";

export const metadata: Metadata = { title: "Bienvenue — NextMoov" };

export default function Page() {
  return <WelcomePage />;
}
