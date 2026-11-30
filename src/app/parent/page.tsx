import type { Metadata } from "next";
import { ParentPage } from "@/components/path-order";
import "../landing.css";
import "../decouvrir/path.css";

export const metadata: Metadata = { title: "Régler un abonnement — NextMoov" };

export default function Page() {
  return <ParentPage />;
}
