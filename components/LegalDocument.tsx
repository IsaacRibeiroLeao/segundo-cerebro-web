import Link from "next/link";
import { Mark } from "./Mark";
import { LEGAL_VERSION, LEGAL_DATE, LEGAL_OPERATOR, LEGAL_CNPJ, LEGAL_LOCATION, SUPPORT_EMAIL, legalLinks } from "@/lib/legal";
import type { ReactNode } from "react";

export function LegalDocument({title, children}: {title:string; children:ReactNode}) {
  return <main className="sc-legal-page" lang="pt-BR">
    <header className="sc-legal-top"><Link href="/" className="brand"><Mark/> Second Brain</Link><Link className="action action-outline" href="/">Voltar ao aplicativo</Link></header>
    <article className="panel sc-legal-document">
      <p className="sc-legal-version">Versão {LEGAL_VERSION} · {LEGAL_DATE}</p>
      <h1>{title}</h1>
      <div className="sc-legal-identity"><strong>{LEGAL_OPERATOR}</strong><span>CNPJ {LEGAL_CNPJ}</span><span>{LEGAL_LOCATION}</span><a href={"mailto:"+SUPPORT_EMAIL}>{SUPPORT_EMAIL}</a></div>
      {children}
      <footer><nav aria-label="Documentos legais">{legalLinks.map((l,i)=><Link key={l.href} href={l.href}>{["Termos de Uso","Política de Privacidade","Condições de Assinatura"][i]}</Link>)}</nav>
        <p>Suporte, cancelamento e privacidade: <a href={"mailto:"+SUPPORT_EMAIL}>{SUPPORT_EMAIL}</a>.</p></footer>
    </article>
  </main>;
}
