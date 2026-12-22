import {readJsonObject,privateJson} from "@/lib/server/http";
import {isBillingCycle,isRequestKey} from "@/lib/billing-plans";
import {backend,auth,subscribe,cancel,respondError,BillingError} from "@/lib/billing-server";
export async function GET(request:Request) {
  try {
    const {user,db}=await auth(request);
    const {data,error}=await db.rpc("sc_billing_status");
    if(error) throw new BillingError(503,"Billing status unavailable.");
    const offer=await backend<{available:boolean}>("offer",{user_id:user.id});
    return privateJson({...data,launch_available:offer.available});
  } catch(e) {return respondError(e);}
}
export async function POST(request:Request) {
  try {
    const {user,db}=await auth(request);
    const body=await readJsonObject(request,8192);
    const {action,cycle,reference}=body as {action?:unknown;cycle?:unknown;reference?:unknown};
    if(action==="subscribe") {
      const selected=cycle===undefined?"monthly":cycle; // backwards-compatible with older clients
      if(!isBillingCycle(selected)) throw new BillingError(400,"Invalid billing cycle.");
      const requestKey=request.headers.get("Idempotency-Key");
      if(!isRequestKey(requestKey)) throw new BillingError(400,"Invalid request. Refresh and try again.");
      const legal=await db.rpc("sc_legal_state");
      if(legal.error) throw new BillingError(503,"Could not verify legal documents.");
      if(legal.data?.accepted!==true) throw new BillingError(403,"Accept the terms before subscribing.");
      return privateJson(await subscribe(user,selected,requestKey,selected==="monthly" && body.launch===true));
    }
    if(action==="cancel") {
      if(!isRequestKey(reference)) throw new BillingError(400,"Invalid request. Refresh and try again.");
      return privateJson(await cancel(user.id,reference));
    }
    throw new BillingError(400,"Invalid action.");
  } catch(e) {return respondError(e);}
}
