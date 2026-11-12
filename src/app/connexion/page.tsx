import type { Metadata } from "next";
import { AccountAccess } from "@/components/account-access";
import { AuthVisual } from "@/components/auth-visual";
import "../foundation.css";
import "../polish.css";
import "./auth.css";

export const metadata: Metadata = { title: "Ton compte — NEXT MOVE" };

export default function ConnectionPage() {
  return <AccountAccess visual={<AuthVisual />} />;
}
