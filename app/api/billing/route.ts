import {isBillingCycle,isRequestKey} from "@/lib/billing-plans";
import {auth,subscribe,cancel,respondError,BillingError} from "@/lib/billing-server";
export async function GET(request:Request) {
  try {
    const {db}=await auth(request);
    const {data,error}=await db.rpc("sc_billing_status");
    if(error) throw new BillingError(503,"Billing status unavailable.");
    return Response.json(data,{headers:{"Cache-Control":"no-store"}});
  } catch(e) {return respondError(e);}
}
export async function POST(request:Request) {
  try {
    const {user,db}=await auth(request);
    const body:unknown=await request.json().catch(()=>null);
    if(!body || typeof body!=="object" || Array.isArray(body)) throw new BillingError(400,"Invalid action.");
    const {action,cycle,reference}=body as {action?:unknown;cycle?:unknown;reference?:unknown};
    if(action==="subscribe") {
      const legal=await db.rpc("sc_legal_state");
      if(legal.error) throw new BillingError(503,"Could not verify legal documents.");
      if(legal.data?.accepted!==true) throw new BillingError(403,"Accept the terms before subscribing.");
      const selected=cycle===undefined?"monthly":cycle; // backwards-compatible with older clients
      if(!isBillingCycle(selected)) throw new BillingError(400,"Invalid billing cycle.");
      const requestKey=request.headers.get("Idempotency-Key");
      if(!isRequestKey(requestKey)) throw new BillingError(400,"Invalid request. Refresh and try again.");
      return Response.json(await subscribe(user,selected,requestKey),{headers:{"Cache-Control":"no-store"}});
    }
    if(action==="cancel") {
      if(!isRequestKey(reference)) throw new BillingError(400,"Invalid request. Refresh and try again.");
      return Response.json(await cancel(user.id,reference),{headers:{"Cache-Control":"no-store"}});
    }
    throw new BillingError(400,"Invalid action.");
  } catch(e) {return respondError(e);}
}
