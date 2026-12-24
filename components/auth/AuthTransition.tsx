"use client";

import type { ReactNode } from "react";
import { useLanguage } from "@/components/Language";
import { Mark } from "@/components/Mark";

type Props = {
  google?: boolean;
  busy?: boolean;
  title?: string;
  description?: string;
  children?: ReactNode;
};

export function AuthTransition({ google, busy = true, title, description, children }: Props) {
  const { tr } = useLanguage();
  return (
    <main className="auth-transition">
      <div className="auth-horizon" aria-hidden="true">
        <svg viewBox="0 0 100 40" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
          <path d="M2 21q9-2 15 5 6-7 15-5M39 7q7 0 11 5 4-5 11-5M69 29q5-1 9 4 4-5 9-4" />
        </svg>
      </div>
      <div className="auth-transition-body">
        <div role="status" aria-atomic="true">
          <div className="auth-symbols" aria-hidden="true">
            <Mark />
            {google && <>
              <span className="auth-bridge" data-busy={busy}><i /><i /><i /></span>
              <span className="auth-google-symbol" />
            </>}
          </div>
          <h1>{title ?? "Second Brain"}</h1>
          {description && <p>{description}</p>}
          {!google && busy && <>
            <span className="sr-only">{tr("Loading")}</span>
            <div aria-hidden="true" className="auth-progress" />
          </>}
        </div>
        {children && <div className="auth-transition-actions">{children}</div>}
      </div>
    </main>
  );
}
