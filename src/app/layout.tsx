import type { Metadata } from "next";
import "./globals.css";
import "./career.css";
import "./clarity.css";
import "./identity.css";
import "./engagement.css";
import "./network.css";
import "./mascot.css";

export const metadata: Metadata = {
  title: "NEXT MOVE — Ton prochain chapitre commence ici",
  description:
    "Construis ton profil, découvre les opportunités et prépare ton prochain mouvement dans le football.",
  robots: { index: false, follow: false },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
