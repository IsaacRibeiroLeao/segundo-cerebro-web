import EmbeddedPostgres from "embedded-postgres";
import type { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:net";

let pg: EmbeddedPostgres, db: Client, dir: string, started=false;
const key = "a".repeat(64); // synthetic fixture key
async function freePort(): Promise<number> {
  const server = createServer();
  return new Promise((resolve,reject)=> {
    server.on("error",reject);
    server.listen(0,"127.0.0.1",()=> {
      const address=server.address();
      if (!address || typeof address==="string") return reject(new Error("No local port"));
      server.close(()=>resolve(address.port));
    });
  });
}
async function setup() {
  dir=await mkdtemp(join(tmpdir(),"sc-invite-test-"));
  pg=new EmbeddedPostgres({ databaseDir:join(dir,"db"), port:await freePort(), user:"postgres",password:randomUUID(),
    persistent:false, autoRehydrateSymlinks:true, postgresFlags:["-h","127.0.0.1","-k",""],
    onLog:()=>undefined, onError:()=>undefined });
  await pg.initialise(); await pg.start(); started=true;
  db=pg.getPgClient("postgres","127.0.0.1"); await db.connect();
  await db.query(await readFile("tests/fixtures/invite-schema.sql","utf8"));
  await db.query(await readFile("supabase/migrations/20261228160000_sc_invite_tokens.sql","utf8"));
}
async function enable(value=true) {
  await db.query("update sc_invites_private.sc_settings set enabled=$1,key_digest=extensions.digest($2,'sha256')",[value,key]);
}
async function rpc<T>(action:string,data:Record<string,unknown>={},client=db): Promise<T> {
  const r=await client.query("select public.sc_invites_backend($1,$2,$3) as value",[key,action,JSON.stringify(data)]);
  return r.rows[0].value;
}
async function user(register=false,provider="email",created?:string) {
  const id=randomUUID();
  await db.query("insert into auth.users(id,created_at,email_confirmed_at,raw_app_meta_data) values($1,coalesce($2::timestamptz,clock_timestamp()),clock_timestamp(),$3)",[id,created??null,JSON.stringify({provider})]);
  if(provider==="google"){
    await db.query("insert into auth.identities(user_id,provider) values($1,'google')",[id]);
    await db.query("insert into auth.sessions(user_id) values($1)",[id]);
  }
  if(register) await enroll(id);
  return id;
}
async function enroll(id:string) { await db.query("insert into sc_admin_private.accounts(user_id) values($1)",[id]); }
async function code(owner:string) { return (await rpc<{code:string}>("profile",{user_id:owner})).code; }
async function click(owner:string,intent?:string) {
  return (await rpc<{intent:string}>("click",{code:await code(owner),intent:intent??null})).intent;
}
async function attempt(intent:string,method="email") {
  return (await rpc<{attempt:string}>("begin",{intent,method})).attempt;
}
async function bind(intent:string,attemptId:string,uid:string) {
  return rpc<boolean>("bind",{intent,attempt:attemptId,user_id:uid});
}
async function referral(inviter:string,method="email") {
  const id=await click(inviter), a=await attempt(id,method), invitee=await user(false,method);
  expect(await bind(id,a,invitee)).toBe(true); await enroll(invitee);
  return {id,invitee};
}
async function balance(uid:string) { return (await rpc<{balance:number}>("profile",{user_id:uid})).balance; }
async function note(uid:string,id=randomUUID()) {
  await db.query("insert into public.sc_notas(id,user_id,conteudo) values($1,$2,'a note') on conflict(id) do update set conteudo=excluded.conteudo",[id,uid]);
  return id;
}
async function threeNotes(uid:string) { await note(uid);await note(uid);await note(uid); }
async function consume(uid:string,kind="question",units=1,client=db):Promise<boolean>{
  const r=await client.query("select public.sc_billing_consume($1,$2,$3) as ok",[uid,kind,units]); return r.rows[0].ok;
}
async function charge(r:{id:string;invitee:string},cycle="monthly",days=9,status="approved"){
  // Alter only synthetic fixture timestamps to exercise eight-day boundaries.
  await db.query("update sc_invites_private.sc_referrals set bound_at=now()-interval '20 days' where id=$1",[r.id]);
  const ref=randomUUID(),payment=randomUUID(),cents=cycle==="annual"?14900:1490;
  await db.query("insert into public.sc_subscriptions(reference,user_id,billing_cycle,amount_cents) values($1,$2,$3,$4)",[ref,r.invitee,cycle,cents]);
  await db.query("insert into public.sc_subscription_payments(invoice_id,payment_id,reference,user_id,status,paid_until,amount_cents) values($1,$2,$3,$4,$5,now()+interval '30 days',$6)",[randomUUID(),payment,ref,r.invitee,status,cents]);
  const approvedAt = new Date(Date.now()-days*86400000).toISOString();
  return {referral:r.id,payment_id:payment,approved_at:approvedAt,valid:status==="approved"};
}
beforeAll(setup,60000);
afterAll(async()=>{ if(db) await db.end(); if(started) await pg.stop(); if(dir) await rm(dir,{recursive:true,force:true}); },30000);

describe("invite migration on isolated PostgreSQL",()=>{
  it("defaults off and preserves the legacy quota even with no configured key",async()=>{
    const uid=await user(true);
    await expect(rpc("profile",{user_id:uid})).rejects.toMatchObject({code:"42501"});
    expect(await consume(uid,"question",10)).toBe(true);
    expect(await consume(uid)).toBe(false);
    await enable();
  });
  it("rejects self-invites, pre-click accounts, the other app's pre-attempt accounts and repeat claims",async()=>{
    const owner=await user(true), older=await user(), id=await click(owner);
    const otherApp=await user(); // after link click but before our actual signup attempt
    const a=await attempt(id);
    expect(await bind(id,a,owner)).toBe(false);
    expect(await bind(id,a,older)).toBe(false);
    expect(await bind(id,a,otherApp)).toBe(false);
    const newUser=await user(); expect(await bind(id,a,newUser)).toBe(true);
    expect(await bind(id,a,newUser)).toBe(true); // ambiguous server retry
    const other=await user(true), second=await click(other), b=await attempt(second);
    expect(await bind(second,b,newUser)).toBe(false);
  });
  it("accepts a Google-created account only during the server-issued Google attempt",async()=>{
    const owner=await user(true), id=await click(owner), a=await attempt(id,"google");
    const wrong=await user(false,"email"); expect(await bind(id,a,wrong)).toBe(false);
    const sharedGoogle=await user(false,"google");
    await db.query("insert into auth.sessions(user_id) values($1)",[sharedGoogle]);
    expect(await bind(id,a,sharedGoogle)).toBe(false);
    const google=await user(false,"google"); expect(await bind(id,a,google)).toBe(true);
  });
  it("retains the first valid click and expires it in 30 days",async()=>{
    const first=await user(true),second=await user(true),id=await click(first);
    expect(await click(second,id)).toBe(id);
    await db.query("update sc_invites_private.sc_referrals set clicked_at=now()-interval '30 days 1 second' where id=$1",[id]);
    expect(await rpc("begin",{intent:id,method:"email"})).toBeNull();
    expect(await click(second,id)).not.toBe(id);
  });
  it("counts only distinct offline inserts, even after deletion/reinsertion, and grants each side once",async()=>{
    const owner=await user(true),r=await referral(owner), id=await note(r.invitee);
    await note(r.invitee,id);
    await db.query("delete from public.sc_notas where id=$1",[id]);
    await note(r.invitee,id);
    expect((await rpc<{notes:number}>("profile",{user_id:r.invitee})).notes).toBe(1);
    await note(r.invitee); await note(r.invitee); await note(r.invitee);
    await rpc("release_notes"); await rpc("release_notes");
    expect(await balance(owner)).toBe(10); expect(await balance(r.invitee)).toBe(10);
  });
  it("caps only the inviter at ten qualified referrals per month",async()=>{
    const owner=await user(true);
    const referrals=[];
    for(let i=0;i<11;i++){const r=await referral(owner);referrals.push(r);await threeNotes(r.invitee);}
    await rpc("release_notes");
    expect(await balance(owner)).toBe(100);
    for(const r of referrals) expect(await balance(r.invitee)).toBe(10);
    expect((await rpc<{qualified:number}>("profile",{user_id:owner})).qualified).toBe(10);
    // Removing an invitee must not free an already-used reward slot.
    await db.query("delete from auth.users where id=$1",[referrals[0].invitee]);
    const another=await referral(owner); await threeNotes(another.invitee); await rpc("release_notes");
    expect(await balance(another.invitee)).toBe(10);expect(await balance(owner)).toBe(100);
  });
  it("pays monthly or annual independently of notes, once, only after eight days",async()=>{
    const owner=await user(true), m=await referral(owner), a=await referral(owner);
    const recent=await referral(owner);
    const early=await charge(recent,"monthly",7.99), monthly=await charge(m,"monthly",8.01), annual=await charge(a,"annual",9);
    expect(await rpc("settle_payment",early)).toBe(false);
    expect(await balance(owner)).toBe(0);
    expect(await rpc("settle_payment",monthly)).toBe(true);
    expect(await rpc("settle_payment",monthly)).toBe(false);
    expect(await rpc("settle_payment",annual)).toBe(true);
    expect(await rpc("settle_payment",annual)).toBe(false);
    expect(await balance(owner)).toBe(180);
    // The existing billing webhook can replay its upsert; rewards remain unique.
    await db.query("update public.sc_subscription_payments set status='approved' where payment_id=$1",[monthly.payment_id]);
    await rpc("settle_payment",monthly);
    expect(await balance(owner)).toBe(180);
  });
  it("prevents refund-before-release and revokes only unspent tokens once after release",async()=>{
    const owner=await user(true), r=await referral(owner), refunded=await referral(owner);
    const p=await charge(r), bad=await charge(refunded,"monthly",9,"refunded");
    expect(await rpc("settle_payment",bad)).toBe(false); expect(await balance(owner)).toBe(0);
    await rpc("settle_payment",p); expect(await balance(owner)).toBe(60);
    expect(await consume(owner,"question",15)).toBe(true);
    expect(await balance(owner)).toBe(55);
    await db.query("update public.sc_subscription_payments set status='refund' where payment_id=$1",[p.payment_id]);
    p.valid=false;
    await rpc("settle_payment",p); await rpc("settle_payment",p);
    expect(await balance(owner)).toBe(0);
    p.valid=true; await rpc("settle_payment",p); expect(await balance(owner)).toBe(0);
  });
  it("honors monthly quota first, uses earliest expiration and never unlocks Pro-only features",async()=>{
    const owner=await user(true),r=await referral(owner);await threeNotes(r.invitee);await rpc("release_notes");
    await db.query("select sc_invites_private.sc_credit($1::uuid,'another-lot:'||$1::uuid::text,3,'notes')",[owner]);
    await db.query("update sc_invites_private.sc_token_ledger set expires_at=now()+interval '1 day' where event_key='another-lot:'||$1::text",[owner]);
    expect(await consume(owner,"question",10)).toBe(true);expect(await balance(owner)).toBe(13);
    expect(await consume(owner,"voice")).toBe(false);expect(await consume(owner,"advanced")).toBe(false);
    expect(await consume(owner,"question",4)).toBe(true);expect(await balance(owner)).toBe(9);
    const lot=await db.query("select sum(d.amount)::int n from sc_invites_private.sc_token_ledger d join sc_invites_private.sc_token_ledger c on c.id=d.credit_id where c.event_key='another-lot:'||$1::text",[owner]);
    expect(lot.rows[0].n).toBe(-3);
    await db.query("update sc_invites_private.sc_token_ledger set expires_at=now()-interval '1 second' where user_id=$1 and amount>0",[owner]);
    expect(await balance(owner)).toBe(0);expect(await consume(owner)).toBe(false);
  });
  it("does not double-spend under simultaneous service-role consumption",async()=>{
    const owner=await user(true),r=await referral(owner);await threeNotes(r.invitee);await rpc("release_notes");
    await consume(owner,"question",10);
    const c1=pg.getPgClient("postgres","127.0.0.1"),c2=pg.getPgClient("postgres","127.0.0.1");
    await Promise.all([c1.connect(),c2.connect()]);
    try {
      await Promise.all([c1.query("set role service_role"),c2.query("set role service_role")]);
      const answers=await Promise.all([consume(owner,"question",6,c1),consume(owner,"question",6,c2)]);
      expect(answers.filter(Boolean)).toHaveLength(1);expect(await balance(owner)).toBe(4);
    } finally { await Promise.all([c1.end(),c2.end()]); }
  });
  it("denies direct client writes, private reads and unauthenticated consumption",async()=>{
    const uid=await user(true);
    const client=pg.getPgClient("postgres","127.0.0.1");await client.connect();
    try {
      for(const role of ["anon","authenticated"]){
        await client.query("set role "+role);
        await expect(client.query("insert into sc_invites_private.sc_token_ledger(user_id,event_key,amount,reason,expires_at) values($1,'fake',999,'notes',now()+interval '90 days')",[uid])).rejects.toMatchObject({code:"42501"});
        await expect(client.query("select * from sc_invites_private.sc_referrals")).rejects.toMatchObject({code:"42501"});
        await expect(consume(uid,"question",1,client)).rejects.toMatchObject({code:"42501"});
      }
      await client.query("set role anon");
      await expect(client.query("select public.sc_invites_backend('bad','profile','{}')")).rejects.toMatchObject({code:"42501"});
      expect((await rpc<{code:string}>("profile",{user_id:uid},client)).code).toBeTruthy();
    } finally{await client.end();}
  });
  it("disabling acquisition leaves earned balances usable",async()=>{
    const owner=await user(true),r=await referral(owner);await threeNotes(r.invitee);await rpc("release_notes");
    await enable(false); try { expect(await consume(owner,"question",11)).toBe(true); await expect(rpc("release_notes")).rejects.toMatchObject({code:"42501"}); }
    finally { await enable(); }
    expect(await balance(owner)).toBe(9);
  });
});
