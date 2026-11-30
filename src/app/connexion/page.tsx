import type { Metadata } from "next";
import { AccountAccess } from "@/components/account-access";
import { AuthVisual } from "@/components/auth-visual";
import "../foundation.css";
import "../polish.css";
import "./auth.css";
import "../responsive.css";

export const metadata: Metadata = { title: "Ton compte — NextMoov" };

export default function ConnectionPage() {
  return <AccountAccess visual={<AuthVisual />} />;
}
