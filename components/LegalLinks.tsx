"use client";
import Link from "next/link";
import { useLanguage } from "./Language";
import { legalLinks, SUPPORT_EMAIL, LEGAL_OPERATOR, LEGAL_CNPJ, LEGAL_LOCATION } from "@/lib/legal";
export function LegalLinks({newTab=false, identity=false}: {newTab?:boolean; identity?:boolean}) {
  const {tr}=useLanguage();
  return <nav className="sc-legal-links" aria-label={tr("Legal documents")}>
    {legalLinks.map(l=><Link href={l.href} key={l.href} target={newTab?"_blank":undefined} rel={newTab?"noopener noreferrer":undefined}>{tr(l.label)}</Link>)}
    <a href={"mailto:"+SUPPORT_EMAIL}>{tr("Contact support")}</a>
    {identity&&<small className="sc-legal-supplier">{LEGAL_OPERATOR} · CNPJ {LEGAL_CNPJ} · {LEGAL_LOCATION}</small>}
  </nav>;
}
