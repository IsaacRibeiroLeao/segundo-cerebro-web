"use client";

import { AuthGate } from "@/components/AuthGate";
import { Shell } from "@/components/Shell";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <AuthGate registerAccount>{() => <Shell>{children}</Shell>}</AuthGate>;
}
