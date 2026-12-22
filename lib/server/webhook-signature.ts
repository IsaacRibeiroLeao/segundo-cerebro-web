import "server-only";
import {createHmac,timingSafeEqual} from "node:crypto";

// Mercado Pago signs data.id, x-request-id and ts (not the body).
// We fetch authoritative resources and apply idempotent DB updates. Keep retries
// valid even if delivery is delayed; never treat the unsigned body as authority.
export function verifiedWebhookId(request:Request,secret:string):string|null {
  const query=new URL(request.url).searchParams;
  const [id]=query.getAll("data.id");
  const rid=request.headers.get("x-request-id");
  const signature=request.headers.get("x-signature")??"";
  if(query.getAll("data.id").length!==1||!id||! /^[a-zA-Z0-9_-]{1,128}$/.test(id)||
    !rid||! /^[a-zA-Z0-9_-]{1,200}$/.test(rid)||signature.length>512)return null;
  const parts=new Map<string,string>();
  for(const item of signature.split(",")){
    const index=item.indexOf("=");if(index<1)return null;
    const key=item.slice(0,index).trim(), value=item.slice(index+1).trim();
    if(parts.has(key))return null;
    parts.set(key,value);
  }
  const ts=parts.get("ts"),v1=parts.get("v1");
  if(!ts||!/^[0-9]{1,16}$/.test(ts)||!v1||! /^[a-f0-9]{64}$/i.test(v1))return null;
  const expected=createHmac("sha256",secret).update("id:"+id.toLowerCase()+";request-id:"+rid+";ts:"+ts+";").digest();
  return timingSafeEqual(expected,Buffer.from(v1,"hex"))?id:null;
}
