import type { Metadata } from "next";
import { AccountAccess } from "@/components/account-access";
import { AuthVisual } from "@/components/auth-visual";
import "../foundation.css";
import "../polish.css";
import "./auth.css";
import "../responsive.css";

// The figures beside the form follow the catalogue: rebuilt at most every five minutes.
export const revalidate = 300;

export const metadata: Metadata = { title: "Ton compte — NextMoov" };

export default function ConnectionPage() {
  return <AccountAccess visual={<AuthVisual />} />;
}
