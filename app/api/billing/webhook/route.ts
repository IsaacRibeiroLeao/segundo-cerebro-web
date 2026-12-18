import {createHmac,timingSafeEqual} from "node:crypto";
import {refreshSubscription,syncInvoice,syncPayment,safeId} from "@/lib/billing-server";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=60;
export async function POST(request:Request) {
  const secret=process.env.MERCADOPAGO_WEBHOOK_SECRET;
  if(!secret) return new Response("Not configured",{status:503});
  try {
    const query=new URL(request.url).searchParams;
    const id=query.get("data.id");
    const rid=request.headers.get("x-request-id");
    const signature=request.headers.get("x-signature")??"";
    const parts=new Map(signature.split(",").map(p=>{const i=p.indexOf("=");return [p.slice(0,i).trim(),p.slice(i+1).trim()] as [string,string];}));
    const ts=parts.get("ts"), v1=parts.get("v1");
    if(!id||!rid||!ts||!/^\d+$/.test(ts)||!v1||! /^[a-f0-9]{64}$/i.test(v1)) return new Response("Invalid signature",{status:401});
    const manifest="id:"+id.toLowerCase()+";request-id:"+rid+";ts:"+ts+";";
    const expected=createHmac("sha256",secret).update(manifest).digest();
    if(!timingSafeEqual(expected,Buffer.from(v1,"hex"))) return new Response("Invalid signature",{status:401});
    const body=await request.json();
    if(String(body?.data?.id).toLowerCase()!==id.toLowerCase()) return new Response("Invalid ID",{status:400});
    if(body.live_mode===false) return new Response("OK");
    const resource=safeId(id);
    switch(body.type??query.get("type")) {
      case "subscription_preapproval": await refreshSubscription(resource);break;
      case "subscription_authorized_payment": await syncInvoice(resource);break;
      case "payment": await syncPayment(resource);break;
      default: break;
    }
    return new Response("OK");
  } catch(e) {
    console.error("Mercado Pago webhook processing failed",e instanceof Error?e.name:"unknown");
    return new Response("Retry",{status:503});
  }
}
