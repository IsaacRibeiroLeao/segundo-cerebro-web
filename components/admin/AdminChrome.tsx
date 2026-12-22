"use client";
import Link from "next/link";
import type {ReactNode} from "react";
import {Mark} from "@/components/Mark";
import {Icon} from "@/components/Icon";
export type Glyph = "grid" | "users" | "card" | "crown" | "trend" | "money" | "back" | "feedback";

export function AdminIcon({ name, size = 20 }: { name: Glyph; size?: number }) {
  const paths: Record<Glyph, ReactNode> = {
    grid: <><rect x="3" y="3" width="7" height="7" rx="1.3" /><rect x="14" y="3" width="7" height="7" rx="1.3" /><rect x="3" y="14" width="7" height="7" rx="1.3" /><rect x="14" y="14" width="7" height="7" rx="1.3" /></>,
    users: <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m20 0v-2a4 4 0 0 0-3-3.9M16 3.2a4 4 0 0 1 0 7.6" /><circle cx="9" cy="7" r="4" /></>,
    card: <><rect x="2.5" y="4.5" width="19" height="15" rx="2.5" /><path d="M3 10h18m-14 5h4" /></>,
    crown: <path d="m3 6 5 5 4-7 4 7 5-5-2 13H5L3 6Z" />,
    trend: <path d="m3 17 6-6 4 4 8-9m-6 0h6v6" />,
    money: <path d="M12 2v20m5-16H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />,
    feedback: <path d="M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H10l-5 4v-4H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm3 5h8m-8 4h5" />,
    back: <path d="M20 12H5m6-6-6 6 6 6" />,
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.65" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

export function Brand() {
  return <Link href="/" className="admin-brand"><Mark /> Second Brain</Link>;
}

export function AccessPage({ heading, icon, children }: { heading: string; icon: "escudo" | "cadeado" | "info"; children?: ReactNode }) {
  return <main className="admin-access"><Brand /><section className="panel admin-access-card">
    <div className="admin-security-icon"><Icon nome={icon} /></div>
    <h1>{heading}</h1>{children}
  </section></main>;
}

