import {describe,expect,it} from "vitest";
import {isLegalState,LEGAL_VERSION,legalLinks} from "../lib/legal";
import {validFeedback,kinds,statuses,kindLabel,statusLabel} from "../lib/feedback";

describe("legal acceptance",()=>{
  const base={accepted:true,study:true,ai:true,version:LEGAL_VERSION,accepted_at:"2026-12-22T14:00:00Z"};
  it("accepts only the current release with consistent consents",()=>{
    expect(isLegalState(base)).toBe(true);
    expect(isLegalState({...base,version:"old"})).toBe(false);
    expect(isLegalState({...base,study:false})).toBe(false);
    expect(isLegalState({...base,study:false,ai:false})).toBe(true);
    expect(isLegalState(null)).toBe(false);
  });
  it("keeps all required documents public and distinct",()=>{
    expect(legalLinks.map(l=>l.href)).toEqual(["/termos","/privacidade","/assinaturas"]);
  });
});
describe("feedback",()=>{
  it("validates trimmed subject and message lengths",()=>{
    expect(validFeedback("   ","valid description")).toBe(false);
    expect(validFeedback("Erro","short")).toBe(false);
    expect(validFeedback("Erro","A tela não carregou.")).toBe(true);
    expect(validFeedback("a".repeat(101),"description")).toBe(false);
    expect(validFeedback("Erro","a".repeat(2001))).toBe(false);
  });
  it("supports every selectable kind and status",()=>{
    for(const k of kinds)expect(kindLabel[k]).toBeTruthy();
    for(const s of statuses)expect(statusLabel[s]).toBeTruthy();
  });
});
