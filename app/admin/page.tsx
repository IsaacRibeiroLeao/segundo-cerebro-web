import type { Metadata } from "next";
import "./admin.css";
import { AdminPortal } from "@/components/AdminPortal";

export const metadata: Metadata = {
  title: "Administração | Second Brain",
  robots: { index: false, follow: false },
};

export default function AdminPage() {
  return <AdminPortal />;
}
