import {auth,subscribe,cancel,respondError,BillingError} from "@/lib/billing-server";
export const runtime="nodejs";
export const dynamic="force-dynamic";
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
    const {user}=await auth(request);
    const {action}=await request.json();
    if(action==="subscribe") return Response.json(await subscribe(user));
    if(action==="cancel") return Response.json(await cancel(user.id));
    throw new BillingError(400,"Invalid action.");
  } catch(e) {return respondError(e);}
}
