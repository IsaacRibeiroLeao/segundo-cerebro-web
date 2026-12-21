"use client";
import { ConfirmAction } from "./ConfirmAction";
import { AnimatedLandscape } from "./AnimatedLandscape";
import { Icon } from "./Icon";
import { Progress } from "@/components/Controls";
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
  const pro = status?.pro;
  const usage = status?.usage;
  const rows = [
    [tr("AI questions and searches"), usage?.questions ?? 0, pro ? 200 : 10, "pro"],
    [tr("Note analyses"), usage?.analyses ?? 0, pro ? 100 : 5, "notas"],
    [tr("Voice transcription"), Math.round((usage?.voice_seconds ?? 0) / 6) / 10, pro ? 30 : 0, pro ? "microfone" : "cadeado"],
  ] as const;
  const benefits = [
    tr("200 AI questions and searches"),
    tr("100 note analyses"),
    tr("30 minutes of transcription"),
    tr("Weekly reviews and theme summaries"),
  ];
  const pending = sub === "pending";
  const renewing = sub === "authorized";
  const canSubscribe = status && (!open || pending) && !pro;
  const [refreshing, setRefreshing] = useState(false);
  const reload = async () => {
    setRefreshing(true);
    try { await refresh(); } finally { setRefreshing(false); }
  };
  return (
    <section className="billing" aria-label={tr("Subscription")}>
      <div className="plan-grid">
        <section className="panel current-plan">
          <div className="plan-caption">{tr("Current plan")}</div>
          {status && <>
            <div className="plan-name">
              <h2>{pro ? "Pro" : tr("Free")}</h2>
              <span className="plan-active">{tr("Active")}</span>
            </div>
            <p>{tr("Unlimited Bible reading and notes.")}</p>
          </>}
          {!status && !error && <p role="status">{tr("Loading subscription…")}</p>}
          <div className="usage-heading">
            <h3>{tr("Monthly usage")}</h3>
            <button type="button" disabled={busy || refreshing} onClick={reload}
              className="action action-outline square" aria-label={tr("Refresh status")} title={tr("Refresh status")}>
              <Icon nome="refazer" className={refreshing ? "size-5 animate-spin" : "size-5"} />
            </button>
          </div>
          {error && <p role="alert" className="notice">{tr(error)}</p>}
          {status && <>
            <div className="plan-usage">
              {rows.map(([label, used, max, icon]) => (
                <div className="usage-row" key={label}>
                  <Icon nome={icon} />
                  <div>
                    <div className="usage-value">
                      <span>{label}</span>
                      <span>{max ? <>{used.toLocaleString(locale)} {tr("of")} {max}{icon === "microfone" ? " min" : ""}</> : tr("Pro only")}</span>
                    </div>
                    {max > 0 && <Progress label={label} value={used} max={max} />}
                  </div>
                </div>
              ))}
            </div>
            <p className="plan-reset"><Icon nome="calendario" />{tr("Usage resets on the first day of each month.")}</p>
          </>}
        </section>
        <section className="panel pro-offer">
          <AnimatedLandscape variant="hills">
            <h2><Icon nome="pro" />Second Brain Pro</h2>
            <div className="pro-price">R$ 14,90 <span>/ {tr("month")}</span></div>
          </AnimatedLandscape>
          <div className="pro-content">
            <ul>
              {benefits.map(text => <li key={text}><Icon nome="check" />{text}</li>)}
            </ul>
            {pro && status.paid_until && <p>{tr("Paid access through")} {new Date(status.paid_until).toLocaleDateString(locale,{timeZone:"America/Fortaleza"})}.</p>}
            {open && (!pro || !renewing) && <p role="status">{pending ? tr("Checkout pending. Complete payment to unlock Pro.") : sub === "creating" ? tr("Checkout is being prepared. Refresh later.") : sub === "paused" ? tr("Subscription paused. Cancel it before starting a new one.") : tr("Awaiting confirmation of your first payment.")}</p>}
            {canSubscribe && <button disabled={busy || refreshing} onClick={() => void action("subscribe")} className="action action-primary">
              {busy ? tr("Please wait…") : pending ? tr("Continue checkout") : tr("Subscribe to Pro")} <Icon nome="avancar" />
            </button>}
            {status && open && sub !== "creating" && (
              <ConfirmAction
                icon="escudo"
                className="action action-outline danger-text"
                disabled={busy || refreshing}
                label={tr("Cancel subscription")}
                title={tr("Cancel your subscription?")}
                description={tr("Future renewals will stop. You keep Pro access through the end of any paid period.")}
                dismiss={tr("Keep subscription")}
                onConfirm={() => void action("cancel")}
              />
            )}
            {message && <p role="status">{message}</p>}
            {status && (canSubscribe || renewing) && <p>{tr("Renews monthly. Cancel anytime.")}</p>}
          </div>
        </section>
      </div>
      <details className="panel plan-details">
        <summary><Icon nome="escudo" />{tr("Payment and cancellation")}<Icon nome="seta" /></summary>
        <p>{tr("Payments are processed by Mercado Pago. Cancel any time; cancellation stops future renewals, and paid access continues until the end of the paid period.")}</p>
        <p>{tr("Weekly reviews and theme summaries count toward your AI question quota.")}</p>
      </details>
      <p className="plan-security"><Icon nome="cadeado" />{tr("Secure payment with Mercado Pago")}</p>
    </section>
  );
}
