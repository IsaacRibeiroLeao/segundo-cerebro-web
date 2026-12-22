import {refreshSubscription,syncInvoice,syncPayment,safeId} from "@/lib/billing-server";
import {BodyError,privateText,readJsonObject} from "@/lib/server/http";
import {verifiedWebhookId} from "@/lib/server/webhook-signature";
export const maxDuration=60;
export async function POST(request:Request) {
  const secret=process.env.MERCADOPAGO_WEBHOOK_SECRET;
  if(!secret)return privateText("Not configured",503);
  try{
    const id=verifiedWebhookId(request,secret);
    if(!id)return privateText("Invalid signature",401);
    const query=new URL(request.url).searchParams;
    const body=await readJsonObject(request,32768);
    const data=body.data;
    if(!data||typeof data!=="object"||Array.isArray(data)||String((data as {id?:unknown}).id).toLowerCase()!==id.toLowerCase())return privateText("Invalid ID",400);
    if(body.live_mode===false)return privateText("OK");
    const resource=safeId(id);
    const type=query.get("type");
    if(type&&body.type!==undefined&&body.type!==type)return privateText("Invalid type",400);
    switch(body.type??type){
      case "subscription_preapproval":await refreshSubscription(resource);break;
      case "subscription_authorized_payment":await syncInvoice(resource);break;
      case "payment":await syncPayment(resource);break;
      default:break;
    }
    return privateText("OK");
  }catch(e){
    if(e instanceof BodyError)return privateText(e.message,e.status);
    console.error("Mercado Pago webhook processing failed",e instanceof Error?e.name:"unknown");
    return privateText("Retry",503);
  }
}
