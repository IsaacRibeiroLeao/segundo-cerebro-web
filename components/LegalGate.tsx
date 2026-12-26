"use client";
import Link from "next/link";
import { createContext, useContext, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { LEGAL_VERSION, isLegalState, type LegalState } from "@/lib/legal";
import { Icon } from "./Icon";
import { AuthTransition } from "./auth/AuthTransition";
import { Mark } from "./Mark";
import { LegalLinks } from "./LegalLinks";
import { useLanguage } from "./Language";
import { Conta } from "./Conta";
import { EmailReminderSettings, reminderPreference } from "./EmailReminders";
import { dismissInvitation, REMINDER_LABEL, REMINDER_DETAIL } from "@/lib/email-preference";

const LegalContext=createContext<{state:LegalState|null; update:(s:LegalState)=>void}>({state:null,update:()=>{}});
export const useLegal=()=>useContext(LegalContext);

export function LegalGate({children}:{children:React.ReactNode}) {
  const {tr}=useLanguage();
  const path=usePathname();
  const [state,setState]=useState<LegalState|null>(null);
  const [error,setError]=useState(false);
  const [retry,setRetry]=useState(0);
  useEffect(()=>{
    let live=true;
    void supabase.rpc("sc_legal_state").abortSignal(AbortSignal.timeout(12000)).then(({data,error})=>{
      if(!live)return;
      if(error||!isLegalState(data)){setState(null);setError(true);}
      else{setState(data);setError(false);}
    },()=>{if(live){setState(null);setError(true);}});
    return ()=>{live=false;};
  },[retry]);
  // Always keep profile access available for support, cancellation and privacy rights.
  if(path==="/perfil" || path==="/notas" || state?.accepted) return <LegalContext.Provider value={{state, update:setState}}>{children}</LegalContext.Provider>;
  if (!state && !error) return <AuthTransition />;
  return <main className="sc-legal-gate"><section className="panel sc-legal-gate-card">
    <div className="brand"><Mark/>Second Brain</div>
    {state ? <LegalAcceptance state={state} onUpdate={setState}/> : <><h1>{tr("Could not verify legal documents.")}</h1>{error&&<button className="action action-primary" onClick={()=>setRetry(n=>n+1)}>{tr("Try again")}</button>}</>}
    <Link href="/notas" className="text-sm underline">{tr("Read, export or delete existing notes")}</Link>
    <Link href="/perfil#feedback" className="text-sm underline">{tr("Account, cancellation and support")}</Link>
    <button type="button" className="text-muted text-sm underline" onClick={()=>void supabase.auth.signOut({scope:"local"})}>{tr("Sign out of account")}</button>
  </section></main>;
}

function LegalAcceptance({state,onUpdate}:{state:LegalState;onUpdate:(s:LegalState)=>void}) {
  const {tr,locale}=useLanguage();
  const account=useContext(Conta);
  const [emailReminders,setEmailReminders]=useState(false);
  const [accepted,setAccepted]=useState(false);
  const [adult,setAdult]=useState(false);
  const [study,setStudy]=useState(false);
  const [ai,setAi]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  async function submit(e:React.FormEvent){
    e.preventDefault();
    if(busy||!accepted||!adult)return;
    setBusy(true);setError("");
    try{
      const r=await supabase.rpc("sc_accept_legal",{p_version:LEGAL_VERSION,p_accept:accepted,p_adult:adult});
      if(r.error||!isLegalState(r.data))throw new Error();
      let next=r.data;
      for(const purpose of ["study","ai"] as const){
        if(!(purpose==="study"?study:study&&ai))continue;
        const result=await supabase.rpc("sc_set_legal_consent",{p_version:LEGAL_VERSION,p_purpose:purpose,p_enabled:true});
        if(result.error||!isLegalState(result.data))throw new Error();
        next=result.data;
      }
      if(emailReminders && !await reminderPreference("enable",locale))throw new Error();
      dismissInvitation(account);
      onUpdate(next);
    }catch{setError("Could not save your choices. Please try again.");}
    finally{setBusy(false);}
  }
  if(state.accepted)return null;
  return <form className="sc-legal-accept" onSubmit={submit}>
    <h1>{tr("Before you continue")}</h1>
    <p className="text-muted text-sm">{tr("Read our documents and choose how your study data can be used. You only need to accept this version once.")}</p>
    <LegalLinks newTab/>
    <fieldset disabled={busy} className="sc-legal-checks">
      <label><input type="checkbox" required checked={accepted} onChange={e=>setAccepted(e.target.checked)}/><span>{tr("I accept the Terms of Use and acknowledge the Privacy Policy and Subscription Terms.")}</span></label>
      <label><input type="checkbox" required checked={adult} onChange={e=>setAdult(e.target.checked)}/><span>{tr("I confirm that I am 18 years of age or older.")}</span></label>
      <div className="sc-consent-box"><h2>{tr("Your study data (optional)")}</h2><label><input type="checkbox" checked={study} onChange={e=>{setStudy(e.target.checked);if(!e.target.checked)setAi(false);}}/><span>{tr("I authorize storing and organizing my study content, which may reveal religious beliefs, to provide my notes, reading progress and connections.")}</span></label></div>
      <div className="sc-consent-box"><h2>{tr("Artificial intelligence (optional)")}</h2><label><input type="checkbox" checked={ai} disabled={!study} onChange={e=>setAi(e.target.checked)}/><span>{tr("I authorize sending relevant notes, questions, recent chat and requested audio to Google Gemini to generate insights, responses and transcriptions. Notes may be analyzed automatically.")}</span></label></div>
      <div className="sc-consent-box"><h2>{tr("Email reminders (optional)")}</h2><label><input type="checkbox" checked={emailReminders} onChange={e=>setEmailReminders(e.target.checked)}/><span>{tr(REMINDER_LABEL)}</span></label><p className="text-muted text-xs">{tr(REMINDER_DETAIL)}</p></div>
    </fieldset>
    <p className="text-muted text-xs">{tr("You can change authorizations in Profile → Privacy. Without study consent, you cannot save or edit study data; without AI consent, AI features are unavailable. You can still access support, cancellation, and existing notes.")}</p>
    {error&&<p className="notice" role="alert">{tr(error)}</p>}
    <button className="action action-primary" disabled={busy||!accepted||!adult}>{tr(busy?"Saving…":"Accept and continue")}<Icon nome="avancar"/></button>
  </form>;
}

export function LegalSettings(){
  const {tr,locale}=useLanguage();
  const {state,update}=useLegal();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [saved,setSaved]=useState(false);
  async function setConsent(purpose:"study"|"ai",enabled:boolean){
    setBusy(true);setError("");setSaved(false);
    try {
      const {data,error}=await supabase.rpc("sc_set_legal_consent",{p_version:LEGAL_VERSION,p_purpose:purpose,p_enabled:enabled});
      if(error||!isLegalState(data))throw new Error();
      update(data);setSaved(true);
    }catch{setError("Could not save your choices. Please try again.");}
    finally{setBusy(false);}
  }
  return <section className="panel sc-privacy-settings">
    <h2>{tr("Privacy and terms")}</h2><LegalLinks newTab/>
    {!state?<p>{tr("Could not verify legal documents.")} <button className="underline" onClick={()=>window.location.reload()}>{tr("Try again")}</button></p>:
      !state.accepted?<LegalAcceptance state={state} onUpdate={update}/>:
      <>
        <p className="text-muted text-sm">{tr("Terms accepted")} · {state.version} · {state.accepted_at&&new Date(state.accepted_at).toLocaleString(locale,{timeZone:"America/Fortaleza"})}</p>
        <div className="sc-consent-box"><h3>{tr("Your study data (optional)")}</h3><label><input type="checkbox" disabled={busy} checked={state.study} onChange={e=>void setConsent("study",e.target.checked)}/><span>{tr("I authorize storing and organizing my study content, which may reveal religious beliefs, to provide my notes, reading progress and connections.")}</span></label></div>
        <div className="sc-consent-box"><h3>{tr("Artificial intelligence (optional)")}</h3><label><input type="checkbox" disabled={busy||!state.study} checked={state.ai} onChange={e=>void setConsent("ai",e.target.checked)}/><span>{tr("I authorize sending relevant notes, questions, recent chat and requested audio to Google Gemini to generate insights, responses and transcriptions. Notes may be analyzed automatically.")}</span></label></div>
        <EmailReminderSettings/>
        <p className="text-muted text-sm">{tr("Turning off study consent also turns off AI. You may still read, export or delete existing notes. Turning off AI does not cancel a paid subscription.")}</p>
        {error&&<p className="notice" role="alert">{tr(error)}</p>}{saved&&<p className="sc-feedback-success" role="status">{tr("Privacy choices saved.")}</p>}
        <Link className="action action-outline" href="/perfil#feedback">{tr("Request access or deletion of data")}</Link>
      </>}
  </section>;
}

