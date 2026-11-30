import type { Metadata } from "next";
import NextMove from "@/components/next-move";
import "../foundation.css";
import "../polish.css";
import "../opportunities.css";
import "../locker.css";
import "../home.css";
import "../responsive.css";
export const metadata: Metadata = { title: "Espace membre — NextMoov" };

export default function Home() {
  return <NextMove />;
}
