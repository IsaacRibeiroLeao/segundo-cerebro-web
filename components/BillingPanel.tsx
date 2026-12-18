"use client";
import { useLanguage } from "@/components/Language";
import {useCallback,useEffect,useState} from "react";
import {supabase} from "@/lib/supabase";
type Status={
  pro:boolean;paid_until:string|null;
  subscription:{status:string;checkout_url:string|null}|null;
  usage:{questions:number;analyses:number;voice_seconds:number};
};
async function billing(method="GET",action?:string){
  const {data}=await supabase.auth.getSession();
  const token=data.session?.access_token;
  if(!token) throw new Error("Please sign in.");
  const response=await fetch("/api/billing",{method,headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:action?JSON.stringify({action}):undefined,cache:"no-store"});
  const result=await response.json();
  if(!response.ok) throw new Error(result.error??"Billing unavailable.");
  return result;
}
export function BillingPanel(){
  const { tr, locale } = useLanguage();
  const [status,setStatus]=useState<Status|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [message,setMessage]=useState("");
  const refresh=useCallback(async()=>{
    try{setStatus(await billing());setError("");}
    catch(e){setError((e as Error).message);}
  },[]);
  useEffect(()=>{
    let active=true;
    void billing().then(data=>{if(active){setStatus(data);setError("");}}).catch(e=>{if(active)setError((e as Error).message);});
    return()=>{active=false;};
  },[]);
  useEffect(()=>{
    if(!status || !["pending","authorized","creating"].includes(status.subscription?.status??"") || status.pro)return;
    const timer=setInterval(()=>{void refresh();},10000);
    return()=>clearInterval(timer);
  },[status,refresh]);
  const action=async(a:"subscribe"|"cancel")=>{
    if(a==="cancel"&&!window.confirm(tr("Cancel future renewals? You keep access through your paid period.")))return;
    setBusy(true);setError("");setMessage("");
    try{
      const r=await billing("POST",a);
      if(a==="subscribe"&&r.url){window.location.assign(r.url);return;}
      if(a==="cancel"){setMessage(r.cancelled?tr("Subscription cancelled."):tr("Cancellation is being processed."));await refresh();}
    }catch(e){setError((e as Error).message);}
    finally{setBusy(false);}
  };
  const sub=status?.subscription?.status;
  const open=sub==="pending"||sub==="authorized"||sub==="paused"||sub==="creating";
  const limits=status?.pro?[200,100,1800]:[10,5,0];
  const usage=status?.usage;
  const rows=[[tr("AI questions & semantic searches"),usage?.questions??0,limits[0]],[tr("AI note analyses"),usage?.analyses??0,limits[1]],[tr("Voice transcription (minutes)"),Math.round((usage?.voice_seconds??0)/60*10)/10,limits[2]/60]] as const;
  return <section id="assinatura" className="mt-6 rounded-2xl border border-line bg-card p-5">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><p className="text-xs font-medium uppercase tracking-wide text-muted">{tr("Subscription")}</p><h2 className="font-serif text-2xl text-ink">{status?.pro?"Second Brain Pro":tr("Second Brain Free")}</h2></div>
      <div className="text-right"><p className="font-serif text-2xl text-accent">R$ 14,90</p><p className="text-xs text-muted">{tr("per month · recurring")}</p></div>
    </div>
    <p className="mt-3 text-sm text-muted">{tr("Your notes and Bible reading are always free. Pro includes 200 AI questions and searches, 100 analyses, 30 minutes of transcription and weekly reviews and theme summaries (within the AI question allowance).")}</p>
    {status&&<div className="mt-4 grid gap-3">
      {rows.map(([label,used,max])=><div key={label}>
        <div className="flex justify-between gap-2 text-sm"><span>{label}</span><span className="text-muted">{used.toLocaleString(locale)} / {max}</span></div>
        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-accent" style={{width:(max?Math.min(100,used/max*100):0)+"%"}}/></div>
      </div>)}
      <p className="text-xs text-muted">{tr("Usage resets on the first day of each month.")}</p>
    </div>}
    {status?.paid_until&&<p className="mt-3 text-sm">{tr("Paid access through")} {new Date(status.paid_until).toLocaleDateString(locale,{timeZone:"America/Fortaleza"})}.</p>}
    {sub&&open&&!status?.pro&&<p className="mt-3 text-sm text-muted">{sub==="pending"?tr("Checkout pending. Complete payment to unlock Pro."):sub==="creating"?tr("Checkout is being prepared. Refresh later."):sub==="paused"?tr("Subscription paused. Cancel it before starting a new one."):tr("Awaiting confirmation of your first payment.")}</p>}
    <div className="mt-4 flex flex-wrap gap-3">
      {status&&(!open||sub==="pending")&&<button disabled={busy} onClick={()=>void action("subscribe")} className="btn-accent press rounded-2xl px-4 py-3 text-sm font-medium text-paper disabled:opacity-60">{sub==="pending"?tr("Continue checkout"):tr("Subscribe to Pro")}</button>}
      {status&&open&&sub!=="creating"&&<button disabled={busy} onClick={()=>void action("cancel")} className="press rounded-2xl border border-line px-4 py-3 text-sm text-muted disabled:opacity-50">{tr("Cancel subscription")}</button>}
      <button disabled={busy} onClick={()=>void refresh()} className="press rounded-2xl border border-line px-4 py-3 text-sm text-muted">{tr("Refresh status")}</button>
    </div>
    {!status&&!error&&<p className="mt-3 text-sm text-muted">{tr("Loading subscription…")}</p>}
    {error&&<p role="alert" className="mt-3 text-sm text-red-600">{tr(error)}</p>}
    {message&&<p role="status" className="mt-3 text-sm">{message}</p>}
    <p className="mt-3 text-xs text-muted">{tr("Payments are processed by Mercado Pago. Cancel any time; cancellation stops future renewals, and paid access continues until the end of the paid period.")}</p>
  </section>;
}
