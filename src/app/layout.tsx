import type { Metadata, Viewport } from "next";
import "./base.css";

export const metadata: Metadata = {
  description:
    "Construis ton profil, découvre les opportunités et prépare ton prochain mouvement dans le football.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#0a0b0b",
  viewportFit: "cover",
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
