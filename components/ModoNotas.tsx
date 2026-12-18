"use client";
import { useLanguage } from "@/components/Language";
import { Icon } from "./Icon";
import Link from "next/link";

// Notas e Timeline são duas visões da mesma coisa.
export function ModoNotas({ atual }: { atual: "lista" | "tempo" }) {
  const { tr } = useLanguage();
  const item = (href: string, nome: string, on: boolean) => (
    <Link href={href} aria-current={on ? "page" : undefined}
      className="segment"><Icon nome={href === "/notas" ? "lista" : "linha"} className="size-4" />{nome}</Link>
  );
  return (
    <div className="switcher">
      {item("/notas", tr("List"), atual === "lista")}
      {item("/linha-do-tempo", tr("Timeline"), atual === "tempo")}
    </div>
  );
}
