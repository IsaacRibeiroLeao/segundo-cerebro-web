"use client";

import { AuthGate } from "@/components/AuthGate";
import { Conta } from "@/components/Conta";
import { Shell } from "@/components/Shell";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthGate registerAccount>
      {({ user }) => (
        <Conta.Provider key={user.id} value={user.id}>
          <Shell>{children}</Shell>
        </Conta.Provider>
      )}
    </AuthGate>
  );
}
