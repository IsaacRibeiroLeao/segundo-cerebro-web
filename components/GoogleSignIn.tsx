"use client";

import { useEffect, useState } from "react";
import { useLanguage } from "./Language";
import { googleAvailable, googleStartPath } from "@/lib/google-auth";

export function GoogleSignIn({ disabled }: { disabled: boolean }) {
  const { tr } = useLanguage();
  const [available, setAvailable] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    void googleAvailable(controller.signal).then(value => {
      if (!controller.signal.aborted) setAvailable(value);
    });
    return () => controller.abort();
  }, []);
  if (!available) return null;
  return <div className="mt-6 grid gap-4">
    <button type="button" className="action action-outline w-full" disabled={disabled}
      onClick={() => window.location.assign(googleStartPath)}>
      {tr("Continue with Google")}
    </button>
    <div className="flex items-center gap-3 text-xs text-muted">
      <span className="flex-1 border-t border-line" />
      <span>{tr("or use your email")}</span>
      <span className="flex-1 border-t border-line" />
    </div>
  </div>;
}
