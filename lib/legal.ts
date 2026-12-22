export const LEGAL_VERSION = "2026-12-22.1";
export const LEGAL_DATE = "22 de dezembro de 2026";
export const LEGAL_OPERATOR = "ISAAC RIBEIRO LEAO";
export const LEGAL_CNPJ = "68.378.764/0001-59";
export const LEGAL_LOCATION = "Fátima, Teresina – PI, CEP 64049-508, Brasil";
export const SUPPORT_EMAIL = "isaacribeiroleao@gmail.com";
export type LegalState = { accepted: boolean; study: boolean; ai: boolean; version: string; accepted_at: string | null };
export const legalLinks = [
  { href: "/termos", label: "Terms of use" },
  { href: "/privacidade", label: "Privacy policy" },
  { href: "/assinaturas", label: "Subscription terms" },
] as const;
export function isLegalState(value: unknown): value is LegalState {
  if (!value || typeof value !== "object") return false;
  const x=value as Partial<LegalState>;
  return typeof x.accepted==="boolean" && typeof x.study==="boolean" && typeof x.ai==="boolean" && x.version===LEGAL_VERSION &&
    (x.accepted_at===null||typeof x.accepted_at==="string") && (!x.ai||x.study);
}
