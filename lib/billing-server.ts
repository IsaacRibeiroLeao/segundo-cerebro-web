import "server-only";
import { createClient } from "@supabase/supabase-js";

import { BILLING_PLANS, isBillingCycle, isRequestKey, matchesAmount, providerCycle, type BillingCycle } from "./billing-plans";
const BACK_URL = "https://segundo-cerebro-web-psi.vercel.app/perfil#assinatura";
export class BillingError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export class ProviderError extends Error {
  constructor(public status: number) { super("Mercado Pago request failed"); }
}
export function respondError(e: unknown) {
  if (e instanceof BillingError) return Response.json({ error: e.message }, {status:e.status});
  console.error("Billing operation failed", e instanceof ProviderError ? e.status : "internal");
  return Response.json({error:"Billing is temporarily unavailable. Please try again later."}, {status:503});
}
function env(name: string) {
  const v = process.env[name];
  if (!v) throw new BillingError(503, "Billing is not configured yet.");
  return v;
}
function client(token?: string) {
  return createClient(env("NEXT_PUBLIC_SUPABASE_URL"), env("NEXT_PUBLIC_SUPABASE_ANON_KEY"), {
    auth:{persistSession:false,autoRefreshToken:false},
    ...(token ? {global:{headers:{Authorization:"Bearer "+token}}} : {})
  });
}
export async function auth(request: Request) {
  const token = request.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
  if (!token) throw new BillingError(401,"Please sign in.");
  const db = client(token);
  const {data,error} = await db.auth.getUser(token);
  if (error || !data.user) throw new BillingError(401,"Please sign in.");
  return {db,user:data.user};
}
type Subscription = {reference:string;user_id:string;provider_id:string|null;status:string;checkout_url:string|null;created?:boolean;billing_cycle:BillingCycle;amount_cents:number;blocked?:boolean};
type ProviderSubscription = {id:string;external_reference:string;status:string;init_point?:string;last_modified?:string;date_created?:string;auto_recurring?:{frequency:number;frequency_type:string;transaction_amount:number;currency_id:string}};
type Invoice = {id:string|number;preapproval_id:string;currency_id:string;transaction_amount:string|number;debit_date:string;last_modified:string;payment?:{id?:string|number;status?:string}};
type Payment = {id:string|number;status:string;transaction_amount:number;currency_id:string;date_last_updated:string;transaction_amount_refunded?:number};
export async function backend<T>(action:string, data:Record<string,unknown>):Promise<T> {
  const {data:result,error} = await client().rpc("sc_billing_backend",{p_key:env("SC_BILLING_DATABASE_KEY"),p_action:action,p_data:data});
  if (error) throw new BillingError(503,"Billing database is unavailable.");
  return result as T;
}
async function mp<T>(path:string,method="GET",body?:Record<string,unknown>,idempotencyKey?:string):Promise<T> {
  const response = await fetch("https://api.mercadopago.com"+path,{
    method, headers:{Authorization:"Bearer "+env("MERCADOPAGO_ACCESS_TOKEN"),"Content-Type":"application/json",...(idempotencyKey?{"X-Idempotency-Key":idempotencyKey}:{})},
    body:body?JSON.stringify(body):undefined,cache:"no-store",signal:AbortSignal.timeout(12000)
  });
  if (!response.ok) throw new ProviderError(response.status);
  return response.json() as Promise<T>;
}
export function safeId(v:unknown) {
  const id=typeof v==="number"?String(v):typeof v==="string"?v:"";
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(id)) throw new BillingError(400,"Invalid resource.");
  return id;
}
function reference(v:unknown) {
  if(typeof v!=="string"||!/^sc_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)) return null;
  return v.slice(3);
}
function checkoutUrl(v:unknown) {
  if(typeof v!=="string") return null;
  try { const url=new URL(v); return url.protocol==="https:" && ["www.mercadopago.com.br","www.mercadopago.com","mercadopago.com.br","mercadopago.com"].includes(url.hostname) ? url.toString() : null; } catch { return null; }
}
function date(v:unknown) {
  if(typeof v!=="string" || !Number.isFinite(Date.parse(v))) throw new BillingError(503,"Provider date unavailable.");
  return new Date(v).toISOString();
}
export async function syncSubscription(p:ProviderSubscription) {
  const ref=reference(p.external_reference);
  if(!ref) return null;
  if(!["pending","authorized","paused","cancelled"].includes(p.status)) throw new BillingError(503,"Unexpected subscription status.");
  const cycle=providerCycle(p.auto_recurring);
  if(!cycle) throw new BillingError(503,"Subscription terms do not match.");
  const saved=await backend<Subscription|null>("sync",{reference:ref,provider_id:safeId(p.id),status:p.status,checkout_url:checkoutUrl(p.init_point),updated_at:date(p.last_modified??p.date_created),billing_cycle:cycle,amount_cents:BILLING_PLANS[cycle].amountCents});
  if(saved && (saved.billing_cycle!==cycle || saved.amount_cents!==BILLING_PLANS[cycle].amountCents)) throw new BillingError(503,"Subscription terms do not match.");
  return saved;
}
export async function refreshSubscription(id:string) {
  const providerId=safeId(id);
  const p=await mp<ProviderSubscription>("/preapproval/"+providerId);
  if(safeId(p.id)!==providerId) throw new BillingError(503,"Subscription identifier mismatch.");
  return syncSubscription(p);
}
export async function subscribe(user:{id:string;email?:string},cycle:BillingCycle,requestKey:string) {
  if(!isRequestKey(requestKey)) throw new BillingError(400,"Invalid request. Refresh and try again.");
  if(!isBillingCycle(cycle)) throw new BillingError(400,"Invalid billing cycle.");
  const plan=BILLING_PLANS[cycle];
  env("MERCADOPAGO_WEBHOOK_SECRET"); env("MERCADOPAGO_ACCESS_TOKEN");
  if(!user.email) throw new BillingError(400,"An email address is required.");
  const s=await backend<Subscription>("reserve",{user_id:user.id,billing_cycle:cycle,request_key:requestKey});
  if(s.blocked) throw new BillingError(409,"You already have paid access. Wait until it ends before subscribing again.");
  if(s.billing_cycle!==cycle || s.amount_cents!==plan.amountCents) throw new BillingError(409,"Cancel the existing checkout before choosing a different billing cycle.");
  if(!s.created) {
    if(["cancelled","creation_failed"].includes(s.status)) throw new BillingError(409,"This checkout is closed. Refresh and start a new checkout.");
    let latest:Subscription|null=s;
    if(s.provider_id) latest=await refreshSubscription(s.provider_id);
    else if(s.status==="creating") {
      // A previous POST may have succeeded even if its response was lost.
      // Only reconcile by exact reference; never repeat a potentially successful POST.
      const query=new URLSearchParams({payer_email:user.email,transaction_amount:String(plan.amountCents/100),limit:"20"});
      const page=await mp<{results:ProviderSubscription[]}>("/preapproval/search?"+query);
      const matches=(Array.isArray(page.results)?page.results:[]).filter(p=>p.external_reference==="sc_"+s.reference);
      if(matches.length>1) throw new BillingError(503,"Checkout requires manual reconciliation.");
      if(matches.length===1) latest=await refreshSubscription(safeId(matches[0].id));
    }
    if(latest?.reference===s.reference && latest?.billing_cycle===cycle && latest?.status==="pending" && checkoutUrl(latest.checkout_url)) return {url:latest.checkout_url};
    throw new BillingError(409,"An existing subscription or checkout is being processed. Refresh your account.");
  }
  let p:ProviderSubscription;
  try {
    p=await mp<ProviderSubscription>("/preapproval","POST",{
      reason:cycle==="annual"?"Second Brain Pro Anual":"Second Brain Pro Mensal",external_reference:"sc_"+s.reference,payer_email:user.email,
      auto_recurring:{frequency:plan.months,frequency_type:"months",transaction_amount:plan.amountCents/100,currency_id:"BRL"},
      status:"pending",back_url:BACK_URL
    },s.reference);
  } catch(e) {
    // Keep ambiguous network/server failures reserved to prevent duplicate subscriptions.
    if(e instanceof ProviderError && [400,401,403,422].includes(e.status)) await backend("failed",{reference:s.reference});
    throw e;
  }
  if(p.external_reference!=="sc_"+s.reference) throw new BillingError(503,"Subscription reference mismatch.");
  const saved=await syncSubscription(p);
  const url=checkoutUrl(saved?.checkout_url);
  if(!url) throw new BillingError(503,"Checkout is being prepared. Refresh your account.");
  return {url};
}
export async function cancel(userId:string,ref:string) {
  if(!isRequestKey(ref)) throw new BillingError(400,"Invalid request. Refresh and try again.");
  const s=await backend<Subscription|null>("cancel_target",{user_id:userId,reference:ref});
  if(s?.status==="cancelled") return {cancelled:true}; // an identical retry is a no-op
  if(!s?.provider_id || !["pending","authorized","paused"].includes(s.status)) throw new BillingError(409,"No subscription is available to cancel.");
  // A retry targets the same subscription, never a newer subscription on this account.
  let p:ProviderSubscription;
  try { p=await mp<ProviderSubscription>("/preapproval/"+safeId(s.provider_id),"PUT",{status:"cancelled"}); }
  catch(e) {
    const current=await refreshSubscription(s.provider_id);
    if(current?.reference===s.reference && current.status==="cancelled") return {cancelled:true};
    throw e;
  }
  if(p.external_reference!=="sc_"+s.reference) throw new BillingError(503,"Subscription reference mismatch.");
  await syncSubscription(p);
  return {cancelled:p.status==="cancelled"};
}
export async function syncInvoice(id:string,expectedPaymentId?:string) {
  const invoice=await mp<Invoice>("/authorized_payments/"+safeId(id));
  const subscription=await refreshSubscription(safeId(invoice.preapproval_id));
  if(!subscription) return;
  const cycle=subscription.billing_cycle;
  if(!isBillingCycle(cycle)||subscription.amount_cents!==BILLING_PLANS[cycle].amountCents||!matchesAmount(invoice.transaction_amount,invoice.currency_id,cycle)||safeId(invoice.id)!==safeId(id)) throw new BillingError(503,"Unexpected invoice amount or identifier.");
  const paymentId=invoice.payment?.id ? safeId(invoice.payment.id) : null;
  if(!paymentId || (expectedPaymentId && paymentId!==expectedPaymentId)) return; // stale or not yet linked
  const payment=await mp<Payment>("/v1/payments/"+paymentId);
  const validPrice=matchesAmount(payment.transaction_amount,payment.currency_id,cycle) && Number(payment.transaction_amount_refunded??0)===0;
  const status=validPrice ? payment.status : "invalid_amount_or_refunded";
  if(safeId(payment.id)!==paymentId) throw new BillingError(503,"Payment identifier mismatch.");
  await backend("invoice",{provider_id:subscription.provider_id,invoice_id:safeId(invoice.id),payment_id:paymentId,status,billing_cycle:cycle,amount_cents:subscription.amount_cents,debit_date:date(invoice.debit_date),updated_at:date(payment.date_last_updated)});
}
export async function syncPayment(id:string) {
  const found=await backend<{invoice_id:string}|null>("payment_lookup",{payment_id:safeId(id)});
  if(found) { await syncInvoice(found.invoice_id); return; }
  // Payment notifications may precede the invoice notification. The provider
  // can look up the recurring charge by payment ID; re-fetch its authoritative state.
  const query=new URLSearchParams({payment_id:safeId(id),limit:"2"});
  const page=await mp<{results:Invoice[]}>("/authorized_payments/search?"+query);
  const matches=(Array.isArray(page.results)?page.results:[]).filter(i=>String(i.payment?.id??"")===String(id));
  if(matches.length===1) await syncInvoice(safeId(matches[0].id),safeId(id));
  else if(matches.length>1) throw new BillingError(503,"Payment requires manual reconciliation.");
}
