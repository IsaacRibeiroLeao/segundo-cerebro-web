import "server-only";
import { createClient } from "@supabase/supabase-js";

const PRICE = 14.9;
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
type Subscription = {reference:string;user_id:string;provider_id:string|null;status:string;checkout_url:string|null;created?:boolean};
type ProviderSubscription = {id:string;external_reference:string;status:string;init_point?:string;last_modified?:string;date_created?:string;auto_recurring?:{frequency:number;frequency_type:string;transaction_amount:number;currency_id:string}};
type Invoice = {id:string|number;preapproval_id:string;currency_id:string;transaction_amount:string|number;debit_date:string;last_modified:string;payment?:{id?:string|number;status?:string}};
type Payment = {id:string|number;status:string;transaction_amount:number;currency_id:string;date_last_updated:string;transaction_amount_refunded?:number};
export async function backend<T>(action:string, data:Record<string,unknown>):Promise<T> {
  const {data:result,error} = await client().rpc("sc_billing_backend",{p_key:env("SC_BILLING_DATABASE_KEY"),p_action:action,p_data:data});
  if (error) throw new BillingError(503,"Billing database is unavailable.");
  return result as T;
}
async function mp<T>(path:string,method="GET",body?:Record<string,unknown>):Promise<T> {
  const response = await fetch("https://api.mercadopago.com"+path,{
    method, headers:{Authorization:"Bearer "+env("MERCADOPAGO_ACCESS_TOKEN"),"Content-Type":"application/json"},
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
  const a=p.auto_recurring;
  if(!a||Number(a.transaction_amount)!==PRICE||a.currency_id!=="BRL"||Number(a.frequency)!==1||a.frequency_type!=="months") throw new BillingError(503,"Subscription terms do not match.");
  return backend<Subscription|null>("sync",{reference:ref,provider_id:safeId(p.id),status:p.status,checkout_url:checkoutUrl(p.init_point),updated_at:date(p.last_modified??p.date_created)});
}
export async function refreshSubscription(id:string) {
  return syncSubscription(await mp<ProviderSubscription>("/preapproval/"+safeId(id)));
}
export async function subscribe(user:{id:string;email?:string}) {
  env("MERCADOPAGO_WEBHOOK_SECRET"); env("MERCADOPAGO_ACCESS_TOKEN");
  if(!user.email) throw new BillingError(400,"An email address is required.");
  const s=await backend<Subscription>("reserve",{user_id:user.id});
  if(!s.created) {
    const latest=s.provider_id ? await refreshSubscription(s.provider_id) : s;
    if(latest?.status==="pending" && checkoutUrl(latest.checkout_url)) return {url:latest.checkout_url};
    throw new BillingError(409,"An existing subscription or checkout is being processed. Refresh your account.");
  }
  let p:ProviderSubscription;
  try {
    p=await mp<ProviderSubscription>("/preapproval","POST",{
      reason:"Second Brain Pro",external_reference:"sc_"+s.reference,payer_email:user.email,
      auto_recurring:{frequency:1,frequency_type:"months",transaction_amount:PRICE,currency_id:"BRL"},
      status:"pending",back_url:BACK_URL
    });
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
export async function cancel(userId:string) {
  const s=await backend<Subscription|null>("current",{user_id:userId});
  if(!s?.provider_id) throw new BillingError(409,"No subscription is available to cancel.");
  const p=await mp<ProviderSubscription>("/preapproval/"+safeId(s.provider_id),"PUT",{status:"cancelled"});
  if(p.external_reference!=="sc_"+s.reference) throw new BillingError(503,"Subscription reference mismatch.");
  await syncSubscription(p);
  return {cancelled:p.status==="cancelled"};
}
export async function syncInvoice(id:string) {
  const invoice=await mp<Invoice>("/authorized_payments/"+safeId(id));
  const subscription=await refreshSubscription(safeId(invoice.preapproval_id));
  if(!subscription) return;
  if(invoice.currency_id!=="BRL"||Number(invoice.transaction_amount)!==PRICE) throw new BillingError(503,"Unexpected invoice amount.");
  const paymentId=invoice.payment?.id ? safeId(invoice.payment.id) : null;
  if(!paymentId) return; // wait for a payment event
  const payment=await mp<Payment>("/v1/payments/"+paymentId);
  const validPrice=payment.currency_id==="BRL" && Number(payment.transaction_amount)===PRICE && Number(payment.transaction_amount_refunded??0)===0;
  const status=validPrice ? payment.status : "invalid_amount_or_refunded";
  if(safeId(payment.id)!==paymentId) throw new BillingError(503,"Payment identifier mismatch.");
  await backend("invoice",{provider_id:subscription.provider_id,invoice_id:safeId(invoice.id),payment_id:paymentId,status,debit_date:date(invoice.debit_date),updated_at:date(payment.date_last_updated)});
}
export async function syncPayment(id:string) {
  const found=await backend<{invoice_id:string}|null>("payment_lookup",{payment_id:safeId(id)});
  if(found) await syncInvoice(found.invoice_id);
}
