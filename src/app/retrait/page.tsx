import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";
import { RemovalLink } from "@/components/removal-link";
import { publisher } from "@/lib/legal";
import "../landing.css";
import "../legal.css";

export const metadata: Metadata = {
  title: "Retirer mes coordonnées | NextMoov",
  description: "Retrait immédiat de vos coordonnées du Réseau NextMoov.",
  robots: { index: false, follow: false },
};

export default function Page() {
  return (
    <LegalPage title="Retirer mes coordonnées">
      <RemovalLink email={publisher.email} />
      <p>
        Pour savoir d’où viennent vos coordonnées et à quoi elles servent, consultez la page{" "}
        <a href="/personnes-referencees/">Vous êtes référencé ?</a>
      </p>
    </LegalPage>
  );
}
