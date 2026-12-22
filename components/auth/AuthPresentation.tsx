"use client";
import {useLanguage} from "@/components/Language";
import {AnimatedLandscape} from "@/components/AnimatedLandscape";
import {Mark} from "@/components/Mark";
import {requisitosSenha} from "@/lib/senha";
export function Regras({ senha, confirmar }: { senha: string; confirmar?: string }) {
  const { tr } = useLanguage();
  const itens = requisitosSenha(senha);
  if (confirmar !== undefined)
    itens.push({
      label: tr("Passwords match"),
      ok: !!senha && confirmar === senha,
    });
  return (
    <ul className="requirements" id="rules" aria-label={tr("Password requirements")}>
      {itens.map((item) => (
        <li key={item.label} data-ok={item.ok}>
          <span aria-hidden="true">{item.ok ? "✓" : ""}</span>
          <span className="sr-only">{item.ok ? tr("Met:") + " " : tr("Required:") + " "}</span>
          {tr(item.label)}
        </li>
      ))}
    </ul>
  );
}

export function Landscape() {
  const { tr } = useLanguage();
  return (
    <AnimatedLandscape variant="landscape">
      <div className="brand">
        <Mark />
        Second Brain
      </div>
      <p>
        {tr("Your Bible study notes,")}
        <br />
        {tr("connected.")}
      </p>
    </AnimatedLandscape>
  );
}

