import type { Metadata } from "next";
import { AdminConsole } from "@/components/admin-console";
import "./admin.css";

export const metadata: Metadata = { title: "Administration — NextMoov" };

export default function AdminPage() {
  return <AdminConsole />;
}
