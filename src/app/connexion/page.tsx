import type { Metadata } from "next";
import { AccountAccess } from "@/components/account-access";
import "./auth.css";

export const metadata: Metadata = { title: "Ton compte — NEXT MOVE" };

export default function ConnectionPage() {
  return <AccountAccess />;
}
