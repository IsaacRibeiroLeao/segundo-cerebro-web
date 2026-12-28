"use client";
import { LegalLinks } from "./LegalLinks";
import { useLegal } from "./LegalGate";
import { ConfirmAction } from "./ConfirmAction";
import { AnimatedLandscape } from "./AnimatedLandscape";
import { Icon } from "./Icon";
import { Progress } from "@/components/Controls";
import { useLanguage } from "@/components/Language";
import {useCallback,useEffect,useRef,useState} from "react";
import { LAUNCH_CENTS, BILLING_PLANS, annualSavingsCents, type BillingCycle } from "@/lib/billing-plans";
import {supabase} from "@/lib/supabase";
type Status={
  launch_available:boolean;pro:boolean;paid_until:string|null;active_cycle:BillingCycle|null;
  subscription:{launch:boolean;reference:string;status:string;checkout_url:string|null;billing_cycle:BillingCycle;amount_cents:number}|null;
  usage:{questions:number;analyses:number;voice_seconds:number};
};
async function billing(method="GET",action?:string,cycle?:BillingCycle,requestKey?:string,reference?:string,launch=false){
  const {data}=await supabase.auth.getSession();
  const token=data.session?.access_token;
  if(!token) throw new Error("Please sign in.");
  const response=await fetch("/api/billing",{method,headers:{Authorization:"Bearer "+token,"Content-Type":"application/json",...(requestKey?{"Idempotency-Key":requestKey}:{})},body:action?JSON.stringify({action,launch,...(cycle?{cycle}:{}),...(reference?{reference}:{})}):undefined,cache:"no-store"});
  const result=await response.json();
  if(!response.ok) throw new Error(result.error??"Billing unavailable.");
  return result;
}
export function BillingPanel(){
  const { tr, locale } = useLanguage();
  const { state: legal } = useLegal();
  const [status,setStatus]=useState<Status|null>(null);
  const [busy,setBusy]=useState(false);
  const inFlight=useRef(false);
  const checkoutIntent=useRef<{cycle:BillingCycle;key:string}|null>(null);
  const [selectedCycle,setSelectedCycle]=useState<BillingCycle>("monthly");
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
    if(inFlight.current)return;
    inFlight.current=true;
    setBusy(true);setError("");setMessage("");
    try{
      if(a==="subscribe" && checkoutIntent.current?.cycle!==displayCycle) {
        checkoutIntent.current={cycle:displayCycle,key:crypto.randomUUID()};
      }
      const r=await billing("POST",a,a==="subscribe"?displayCycle:undefined,
        a==="subscribe"?checkoutIntent.current?.key:undefined,
        a==="cancel"?status?.subscription?.reference:undefined,promotional);
      if(a==="subscribe"&&r.url){window.location.assign(r.url);return;}
      if(a==="cancel"){if(r.cancelled)checkoutIntent.current=null;setMessage(r.cancelled?tr("Subscription cancelled."):tr("Cancellation is being processed."));await refresh();}
    }catch(e){
      const msg=(e as Error).message;
      // Only a definitively closed checkout permits a fresh intent. Uncertain
      // network failures keep the same key until recovery or explicit cancellation.
      if(msg==="This checkout is closed. Refresh and start a new checkout.") checkoutIntent.current=null;
      if(msg==="The offer changed. Review the price and try again.") {
        checkoutIntent.current=null;
        await refresh();
      }
      setError(msg);
    }
    finally{inFlight.current=false;setBusy(false);}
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
    tr("Smart daily memory"),
  ];
  const pending = sub === "pending";
  const renewing = sub === "authorized";
  const canSubscribe = status && (!open || pending || sub==="creating") && !pro;
  const canChoose = !!status && !open && !pro;
  // Pending and existing subscriptions display their actual reserved product, not a new selection.
  const displayCycle:BillingCycle = open ? status?.subscription?.billing_cycle ?? "monthly" : pro ? status?.active_cycle ?? "monthly" : selectedCycle;
  const money=(cents:number)=>new Intl.NumberFormat(locale,{style:"currency",currency:"BRL"}).format(cents/100);
  const eligible=canChoose && status?.launch_available===true;
  const promotional=displayCycle==="monthly" && (eligible || (open && status?.subscription?.amount_cents===LAUNCH_CENTS));
  const displayPrice = promotional ? LAUNCH_CENTS : open ? status?.subscription?.amount_cents ?? BILLING_PLANS[displayCycle].amountCents : BILLING_PLANS[displayCycle].amountCents;
  const [refreshing, setRefreshing] = useState(false);
  const reload = async () => {
    setRefreshing(true);
    try { await refresh(); } finally { setRefreshing(false); }
  };
  return (
    <section className="billing" aria-label={tr("Subscription")}>
      <div className="plan-grid" data-offer-first={!!canSubscribe}>
        <section className="panel current-plan">
          <div className="plan-caption">{tr("Current plan")}</div>
          {status && <>
            <div className="plan-name">
              <h2>{pro ? "Pro · "+tr(BILLING_PLANS[status.active_cycle ?? "monthly"].name) : tr("Free")}</h2>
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
          {error && !canSubscribe && <p role="alert" className="notice">{tr(error)}</p>}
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
            <div className="pro-price">{money(displayPrice)} <span>/ {tr(displayCycle==="annual"?"year":"month")}</span></div>
          </AnimatedLandscape>
          <div className="pro-content">
            {canChoose && <fieldset className="billing-options" disabled={busy || refreshing}>
              <legend>{tr("Choose how to pay")}</legend>
              {(["monthly","annual"] as const).map(cycle=><label key={cycle} className="billing-option" data-selected={displayCycle===cycle}>
                <input type="radio" name="billing-cycle" value={cycle} checked={displayCycle===cycle} onChange={()=>{checkoutIntent.current=null;setSelectedCycle(cycle);}} />
                <span className="billing-option-info"><strong>{tr(BILLING_PLANS[cycle].name)}</strong><span>{money(cycle==="monthly" && eligible?LAUNCH_CENTS:BILLING_PLANS[cycle].amountCents)} / {tr(cycle==="annual"?"year":"month")}</span></span>
                {cycle==="monthly" && eligible && <span className="billing-saving">{tr("First 3 months")}</span>}
                {cycle==="annual" && <span className="billing-saving">{tr("2 months free")}</span>}
              </label>)}
              {displayCycle==="annual" && <p className="billing-discount">{tr("Save")} {money(annualSavingsCents())} {tr("compared with 12 regular monthly payments.")}</p>}
            </fieldset>}
            {promotional && <p className="launch-terms">
              <strong>{tr("First 10 monthly subscribers")}</strong><br />
              {tr("R$ 9.90 for each of the first 3 monthly payments. From the fourth payment, R$ 14.90 per month until cancelled.")}
              {canSubscribe && <>{" "}{tr("One offer per account. Complete checkout within 24 hours.")}</>}
            </p>}
            {pending && displayCycle==="monthly" && !promotional && status?.launch_available &&
              <p>{tr("This checkout has the regular price. Cancel it and start a new monthly checkout to get the offer while available.")}</p>}
            <details className="pro-benefits" open={!canSubscribe}>
              <summary>{tr("What’s included in Pro")}</summary>
              <ul>
              {benefits.map(text => <li key={text}><Icon nome="check" />{text}</li>)}
              </ul>
            </details>
            {pro && status.paid_until && <p>{tr("Paid access through")} {new Date(status.paid_until).toLocaleDateString(locale,{timeZone:"America/Fortaleza"})}.</p>}
            {open && (!pro || !renewing) && <p role="status">{pending ? tr("Checkout pending. Complete payment to unlock Pro.") : sub === "creating" ? tr("Checkout is being prepared. Refresh later.") : sub === "paused" ? tr("Subscription paused. Cancel it before starting a new one.") : tr("Awaiting confirmation of your first payment.")}</p>}
            {pending && !pro && <p>{tr("Cancel the existing checkout to choose a different billing cycle.")}</p>}
            {canSubscribe && <div className="sc-checkout-legal"><p><a href="/assinaturas" target="_blank" rel="noopener noreferrer" className="underline">{tr("Subscription terms")}</a> · {tr(promotional?"Review the subscription terms and the price from month four before paying.":"Review the subscription terms before paying. The selected price renews automatically until cancelled.")}</p>{legal?.accepted && !legal.ai && <p>{tr("AI requires separate authorization in Privacy. Without it, AI features are unavailable, even with a paid subscription.")}</p>}{!legal?.accepted && <a href="#privacidade" className="underline">{tr("Accept the terms before subscribing.")}</a>}</div>}
            {error && canSubscribe && <p role="alert" className="notice">{tr(error)}</p>}
            {canSubscribe && <button disabled={busy || refreshing || !legal?.accepted} onClick={() => void action("subscribe")} className="action action-primary">
              {busy ? tr("Please wait…") : pending ? tr("Continue checkout") : sub==="creating" ? tr("Recover checkout") : tr(displayCycle==="annual"?"Subscribe annually":"Subscribe monthly")} <Icon nome="avancar" />
            </button>}
            {canSubscribe && <LegalLinks newTab identity/>}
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
            {status && (canSubscribe || renewing) && <p>{tr(displayCycle==="annual"?"Renews annually. Cancel anytime.":"Renews monthly. Cancel anytime.")}</p>}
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
