import type { Metadata } from "next";
import { Landing } from "@/components/landing";
import { formatPrice, plans } from "@/lib/plans";
import { publicRobots } from "@/lib/site";
import "./landing.css";
import "./sales.css";
import "./legal.css";
import "./decouvrir/path.css";

const title = "NextMoov : le contact direct des clubs de football";
const description = `Trouve un club de foot et débloque le contact direct du coach ou du recruteur. Recherche gratuite, abonnement dès ${formatPrice(plans.starter.priceCents)} par mois, sans engagement.`;
const share = { url: "/images/partage.jpg", width: 1200, height: 630, alt: "NextMoov, le contact direct des clubs de football" };

// The figures of the page follow the catalogue: rebuilt at most every five minutes.
export const revalidate = 300;

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/" },
  robots: publicRobots,
  openGraph: { title, description, url: "/", siteName: "NextMoov", locale: "fr_FR", type: "website", images: [share] },
  twitter: { card: "summary_large_image", title, description, images: [share.url] },
};

export default function Home() {
  return <Landing />;
}
