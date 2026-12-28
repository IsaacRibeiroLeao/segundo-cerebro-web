"use client";

import { useLanguage } from "@/components/Language";
import { NotaPreview } from "./NotaPreview";
import type { Fonte } from "@/lib/types";
import { formatarData } from "@/lib/cerebro";

const citacao = /(\[\d+(?:,\s*\d+)*\])/g;

export function fontesCitadas(texto: string, fontes: Fonte[]) {
  const numeros = new Set(Array.from(texto.matchAll(citacao)).flatMap(([grupo]) =>
    grupo.slice(1, -1).split(",").map(Number)
  ));
  return fontes.filter(f => numeros.has(f.n));
}

export function TextoComCitacoes({ texto, fontes }: { texto: string; fontes: Fonte[] }) {
  const porNumero = new Map(fontes.map(f => [f.n, f]));

  function comLinks(trecho: string) {
    return trecho.split(citacao).map((parte, i) => {
      if (i % 2 === 0) return parte;
      const numeros = parte.slice(1, -1).split(",").map(Number);
      if (!numeros.some(n => porNumero.has(n))) return parte;
      return numeros.map((n, j) => {
        const fonte = porNumero.get(n);
        return fonte ? (
          <NotaPreview key={j} fonte={fonte}
            className="citation-ref press mx-0.5 rounded-md bg-accent-soft px-1.5 py-0.5 align-baseline text-xs font-medium text-accent" />
        ) : `[${n}]`;
      });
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
          <NotaPreview fonte={f} className="flex gap-2 text-sm text-muted hover:text-ink">
            <span className="mt-0.5 h-5 min-w-5 rounded-md bg-accent-soft text-center text-xs font-medium leading-5 text-accent">
              {f.n}
            </span>
            <span className="line-clamp-2">
              {formatarData(f.created_at, locale)}
              {f.referencias?.length ? ` · ${f.referencias.join(", ")}` : ""} — {f.motivo ?? f.trecho}
            </span>
          </NotaPreview>
        </li>
      ))}
    </ul>
  );
}
