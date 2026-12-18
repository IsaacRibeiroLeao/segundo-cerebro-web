"use client";
import { useLanguage } from "@/components/Language";
import Link from "next/link";
import { Mark } from "@/components/Mark";

export default function NotFound() {
  const { tr } = useLanguage();
  return (
    <main className="auth">
      <div className="landscape">
        <div className="brand"><Mark />Second Brain</div>
        <p>404</p>
      </div>
      <div className="mx-auto max-w-sm p-7">
        <h1>{tr("Page not found")}</h1>
        <p className="text-muted">{tr("This link may be out of date.")}</p>
        <Link href="/" className="btn-accent mt-6 inline-block rounded-xl px-5 py-3">{tr("Back to Today")}</Link>
      </div>
    </main>
  );
}
