"use client";

import { useLanguage } from "@/components/Language";
import Link from "next/link";
import type { Fonte } from "@/lib/types";
import { formatarData } from "@/lib/cerebro";

// Troca marcações [1], [2] do texto por links para a nota correspondente.
export function TextoComCitacoes({ texto, fontes }: { texto: string; fontes: Fonte[] }) {
  function comLinks(trecho: string) {
    return trecho.split(/(\[\d+\])/g).map((parte, i) => {
      if (i % 2 === 0) return parte;
      const numero = Number(parte.slice(1, -1));
      const fonte = fontes.find((f) => f.n === numero);
      if (!fonte) return parte;
      return (
        <Link
          key={i}
          href={`/notas#${fonte.id}`}
          className="citation-ref press mx-0.5 rounded-md bg-accent-soft px-1.5 py-0.5 align-baseline text-xs font-medium text-accent"
          title={fonte.trecho}
        >
          {fonte.n}
        </Link>
      );
    });
  }

  // Os grupos capturados pelo split ficam nas posições ímpares.
  const partes = texto.split(/\*\*([^*\r\n]+)\*\*/g);
  return (
    <p className="whitespace-pre-wrap leading-relaxed">
      {partes.map((parte, i) =>
        i % 2 === 1 ? <strong key={i}>{comLinks(parte)}</strong> : comLinks(parte)
      )}
    </p>
  );
}

export function ListaFontes({ fontes }: { fontes: Fonte[] }) {
  const { locale } = useLanguage();
  if (!fontes.length) return null;
  return (
    <ul className="citation-list mt-3 space-y-1.5">
      {fontes.map((f, i) => (
        <li key={f.id} className="anim-fade-up" style={{ animationDelay: `${i * 35}ms` }}>
          <Link href={`/notas#${f.id}`} className="flex gap-2 text-sm text-muted hover:text-ink">
            <span className="mt-0.5 h-5 min-w-5 rounded-md bg-accent-soft text-center text-xs font-medium leading-5 text-accent">
              {f.n}
            </span>
            <span className="line-clamp-2">
              {formatarData(f.created_at, locale)}
              {f.referencias?.length ? ` · ${f.referencias.join(", ")}` : ""} — {f.motivo ?? f.trecho}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
