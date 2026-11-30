import type { Metadata } from "next";
import { PathFinder } from "@/components/path-finder";
import { publicRobots } from "@/lib/site";
import "../landing.css";
import "./path.css";

const title = "Trouve ton club de football et son contact | NextMoov";
const description =
  "Cherche un club de foot par catégorie, ville ou région, vois qui s’occupe du recrutement et débloque son contact. Chercher est gratuit, sans compte.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/decouvrir/" },
  robots: publicRobots,
  openGraph: { title, description, url: "/decouvrir/", images: ["/images/partage.jpg"] },
  twitter: { card: "summary_large_image", title, description, images: ["/images/partage.jpg"] },
};

export default function DiscoverPage() {
  return <PathFinder />;
}
