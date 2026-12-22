import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const db=vi.hoisted(()=>({rpc:vi.fn()}));
vi.mock("server-only",()=>({}));
vi.mock("@supabase/supabase-js",()=>({createClient:()=>db}));
import { subscribe, cancel, reviewLaunch, syncInvoice, syncPayment, syncSubscription } from "../lib/billing-server";

const uid="11111111-1111-4111-8111-111111111111",ref="22222222-2222-4222-8222-222222222222",intent="33333333-3333-4333-8333-333333333333";
const user={id:uid,email:"fixture@example.invalid"};
const checkout="https://www.mercadopago.com.br/subscriptions/checkout?preapproval_id=provider_1";
const now="2026-12-22T15:00:00Z";
const monthly={reference:ref,user_id:uid,provider_id:"provider_1",status:"pending",checkout_url:checkout,billing_cycle:"monthly",amount_cents:1490};
const annual={...monthly,billing_cycle:"annual",amount_cents:14900};
const provider=(cycle:"monthly"|"annual"="annual",status="pending")=>({id:"provider_1",external_reference:"sc_"+ref,status,init_point:checkout,last_modified:now,auto_recurring:{frequency:cycle==="annual"?12:1,frequency_type:"months",transaction_amount:cycle==="annual"?149:14.9,currency_id:"BRL"}});
const json=(body:unknown,status=200)=>Response.json(body,{status});
const fetchMock=vi.fn();
function rpc(fn:(action:string,data:Record<string,unknown>)=>unknown){
  db.rpc.mockImplementation(async (_name:string,args:{p_action:string;p_data:Record<string,unknown>})=>({data:fn(args.p_action,args.p_data),error:null}));
}

describe("billing server idempotent provider interface",()=>{
  beforeEach(()=>{
    db.rpc.mockReset();fetchMock.mockReset();
    vi.stubGlobal("fetch",fetchMock);
    vi.stubEnv("MERCADOPAGO_ACCESS_TOKEN","fake-test-only");
    vi.stubEnv("MERCADOPAGO_WEBHOOK_SECRET","fake-test-only");
    vi.stubEnv("SC_BILLING_DATABASE_KEY","fake-test-only");
  });
  afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();});
  it("creates exactly one annual checkout for a reservation and reuses the provider reference",async()=>{
    let reserved=false;
    rpc((action,data)=>{
      if(action==="reserve") {
        expect(data).toMatchObject({user_id:uid,billing_cycle:"annual",request_key:intent});
        const first=!reserved;reserved=true;
        return {...annual,created:first,provider_id:first?null:"provider_1"};
      }
      if(action==="sync") {expect(data).toMatchObject({billing_cycle:"annual",amount_cents:14900});return annual;}
      throw Error(action);
    });
    fetchMock.mockImplementation(async (url:string,init:RequestInit)=>{
      if(init.method==="POST"){
        expect(new Headers(init.headers).get("X-Idempotency-Key")).toBe(ref);
        expect(JSON.parse(String(init.body)).auto_recurring).toEqual({frequency:12,frequency_type:"months",transaction_amount:149,currency_id:"BRL"});
      }
      expect(url).toContain("/preapproval");
      return json(provider());
    });
    expect(await subscribe(user,"annual",intent)).toEqual({url:checkout});
    expect(await subscribe(user,"annual",intent)).toEqual({url:checkout});
    expect(fetchMock.mock.calls.filter(([,init])=>init.method==="POST")).toHaveLength(1);
  });
  it("does not create another checkout or silently switch a pending monthly subscription",async()=>{
    rpc(()=>({...monthly,created:false}));
    await expect(subscribe(user,"annual",intent)).rejects.toThrow("Cancel the existing checkout");
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("keeps an ambiguous creation reserved and reconciles by exact reference without reposting",async()=>{
    rpc((action)=>action==="reserve"?{...annual,created:false,status:"creating",provider_id:null}:annual);
    fetchMock.mockImplementation(async (url:string,init:RequestInit)=>{
      expect(init.method).toBe("GET");
      return url.includes("search?")?json({results:[{...provider(),external_reference:"another_app"},provider()]}):json(provider());
    });
    expect(await subscribe(user,"annual",intent)).toEqual({url:checkout});
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
  it("does not replay a cancelled intent or cancel a new subscription by mistake",async()=>{
    rpc((action,data)=>{
      if(action==="cancel_target")expect(data).toEqual({user_id:uid,reference:ref});
      return {...annual,status:"cancelled",created:false};
    });
    await expect(subscribe(user,"annual",intent)).rejects.toThrow("checkout is closed");
    expect(await cancel(uid,ref)).toEqual({cancelled:true});
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("rejects a wrong provider amount before updating database state",async()=>{
    await expect(syncSubscription({...provider(),auto_recurring:{...provider().auto_recurring,transaction_amount:14.9}})).rejects.toThrow("terms do not match");
    expect(db.rpc).not.toHaveBeenCalled();
  });
  it("checks annual invoice and payment terms before recording a stable invoice identity",async()=>{
    const invoices:unknown[]=[];
    rpc((action,data)=>{
      if(action==="sync")return annual;
      if(action==="invoice"){invoices.push(data);return {stored:true};}
      throw Error(action);
    });
    fetchMock.mockImplementation(async (url:string)=>{
      if(url.includes("/authorized_payments/"))return json({id:123,preapproval_id:"provider_1",currency_id:"BRL",transaction_amount:149,debit_date:now,last_modified:now,payment:{id:456}});
      if(url.includes("/preapproval/"))return json(provider());
      return json({id:456,status:"approved",transaction_amount:149,currency_id:"BRL",date_last_updated:now,transaction_amount_refunded:0});
    });
    await syncInvoice("123");await syncInvoice("123");
    expect(invoices).toHaveLength(2);
    expect(invoices[0]).toEqual(invoices[1]);
    expect(invoices[0]).toMatchObject({invoice_id:"123",payment_id:"456",billing_cycle:"annual",amount_cents:14900,status:"approved",debit_date:new Date(now).toISOString()});
  });
  it("handles payment notification before the invoice notification and rejects a refunded or short payment",async()=>{
    let recorded:unknown;
    rpc((action,data)=>{
      if(action==="payment_lookup")return null;
      if(action==="sync")return annual;
      if(action==="invoice"){recorded=data;return {stored:true};}
    });
    fetchMock.mockImplementation(async (url:string)=>{
      if(url.includes("authorized_payments/search?"))return json({results:[{id:123,payment:{id:456}}]});
      if(url.includes("/authorized_payments/"))return json({id:123,preapproval_id:"provider_1",currency_id:"BRL",transaction_amount:149,debit_date:now,last_modified:now,payment:{id:456}});
      if(url.includes("/preapproval/"))return json(provider());
      return json({id:456,status:"approved",transaction_amount:149,currency_id:"BRL",date_last_updated:now,transaction_amount_refunded:10});
    });
    await syncPayment("456");
    expect(recorded).toMatchObject({status:"invalid_amount_or_refunded"});
  });
  const launch={...monthly,launch:true,amount_cents:990};
  const discounted=(status="authorized")=>({...provider("monthly",status),
    auto_recurring:{...provider("monthly").auto_recurring,transaction_amount:9.9}});
  it("only sends an explicitly reserved monthly offer to Mercado Pago",async()=>{
    rpc((action,data)=>{
      if(action==="reserve"){
        expect(data.launch).toBe(true);
        return {...launch,created:true};
      }
      expect(data.amount_cents).toBe(990);
      return launch;
    });
    fetchMock.mockResolvedValueOnce(json(discounted("pending")));
    await expect(subscribe(user,"monthly",intent,true)).resolves.toEqual({url:checkout});
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).auto_recurring).toEqual({
      frequency:1,frequency_type:"months",transaction_amount:9.9,currency_id:"BRL"
    });
  });
  it("requires a fresh price confirmation after the last slot is taken",async()=>{
    rpc(()=>({quote_changed:true}));
    await expect(subscribe(user,"monthly",intent,true)).rejects.toThrow("Review the price");
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("does not accept a discounted provider subscription on a normal account",async()=>{
    rpc(()=>monthly);
    await expect(syncSubscription(discounted())).rejects.toThrow("terms do not match");
  });
  it("moves to the normal price only when the database confirms three periods, including retries",async()=>{
    let cents=990;
    const approved=new Set();
    rpc((action,data)=>{
      if(action==="sync")return {...launch,status:"authorized",amount_cents:cents};
      expect(action).toBe("invoice");
      expect(data.amount_cents).toBe(990);
      if(data.status==="approved")approved.add(data.invoice_id);
      return {restore_price:approved.size===3 && cents===990};
    });
    fetchMock.mockImplementation(async(url:string,init:RequestInit)=>{
      const id=url.split("/").pop();
      if(url.includes("/authorized_payments/"))return json({id,preapproval_id:"provider_1",currency_id:"BRL",transaction_amount:9.9,debit_date:now,payment:{id}});
      if(url.includes("/v1/payments/"))return json({id,status:"approved",currency_id:"BRL",transaction_amount:9.9,date_last_updated:now});
      if(init.method==="PUT"){
        expect(approved.size).toBe(3);
        expect(JSON.parse(String(init.body))).toEqual({auto_recurring:{transaction_amount:14.9}});
        cents=1490;
      }
      return json(cents===990?discounted():provider("monthly","authorized"));
    });
    for(const id of ["1","2","2","3","3"])await syncInvoice(id);
    expect(fetchMock.mock.calls.filter(([,init])=>init.method==="PUT")).toHaveLength(1);
  });
  it("rechecks an abandoned checkout before attempting cancellation",async()=>{
    rpc(action=>action==="review_launch"?[{provider_id:"provider_1",reference:ref,expired:true}]:{...launch,status:"authorized"});
    fetchMock.mockImplementation(async(url:string)=>json(url.includes("/search")?{results:[]}:discounted()));
    await expect(reviewLaunch()).resolves.toEqual({checked:1});
    expect(fetchMock.mock.calls.every(([,init])=>init.method==="GET")).toBe(true);
  });
});
