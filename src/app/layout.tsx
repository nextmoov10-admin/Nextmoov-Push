import type { Metadata, Viewport } from "next";
import { SITE_URL } from "@/lib/site";
import { TrafficBeacon } from "@/components/traffic-beacon";
import "./base.css";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  applicationName: "NextMoov",
  // A page that names no title still shows one in the tab.
  title: { default: "NextMoov", template: "%s" },
  manifest: "/manifest.webmanifest",
  openGraph: { siteName: "NextMoov", locale: "fr_FR", type: "website" },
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
      <body>
        {children}
        <TrafficBeacon />
      </body>
    </html>
  );
}
