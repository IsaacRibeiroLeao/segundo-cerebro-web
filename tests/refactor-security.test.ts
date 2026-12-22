import { afterEach, describe, expect, it, vi } from "vitest";
import {createHmac} from "node:crypto";
vi.mock("server-only",()=>({}));
import {bearerToken,readJsonObject,privateJson} from "../lib/server/http";
import {verifiedWebhookId} from "../lib/server/webhook-signature";
import {createAccountCache} from "../lib/client/account-cache";
import {accountStorage,LOCAL_KEYS,clearAccountStorage} from "../lib/client/account-storage";
import {calcularLayout} from "../lib/grafo";
import {readBody,readHistory,boundedInt} from "../supabase/functions/cerebro/input";
import {validateAudio} from "../supabase/functions/cerebro/audio";

const req=(body:string,type="application/json")=>new Request("https://example.invalid",{method:"POST",headers:{"content-type":type},body});
const deferred=<T>()=>{let resolve!:(v:T)=>void;const promise=new Promise<T>(r=>{resolve=r});return{promise,resolve};};

describe("HTTP guardrails",()=>{
  it("accepts only one bearer token and protects private responses",()=>{
    const withAuth=(authorization:string)=>new Request("https://example.invalid",{headers:{authorization}});
    expect(bearerToken(withAuth("Bearer abc.def.ghi"))).toBe("abc.def.ghi");
    expect(bearerToken(withAuth("Bearer a, Bearer b"))).toBeNull();
    expect(bearerToken(withAuth("Basic abc"))).toBeNull();
    expect(privateJson({ok:true}).headers.get("cache-control")).toContain("no-store");
  });
  it("rejects invalid JSON objects, types and large requests regardless of reported length",async()=>{
    await expect(readJsonObject(req('{"ok":true}'))).resolves.toEqual({ok:true});
    await expect(readJsonObject(req("[]"))).rejects.toMatchObject({status:400});
    await expect(readJsonObject(req("{}", "text/plain"))).rejects.toMatchObject({status:415});
    await expect(readJsonObject(req('{"a":"'+ "x".repeat(1000) +'"}'),20)).rejects.toMatchObject({status:413});
  });
  it("rejects invalid and ambiguous webhook signatures",()=>{
    const secret="fixture-secret",id="provider_1",rid="req_1",ts="12345";
    const signature=createHmac("sha256",secret).update("id:"+id+";request-id:"+rid+";ts:"+ts+";").digest("hex");
    const request=(v1:string,path="?data.id="+id)=>new Request("https://example.invalid/"+path,{headers:{"x-signature":"ts="+ts+",v1="+v1,"x-request-id":rid}});
    expect(verifiedWebhookId(request(signature),secret)).toBe(id);
    expect(verifiedWebhookId(request("0".repeat(64)),secret)).toBeNull();
    expect(verifiedWebhookId(request(signature,"?data.id=provider_1&data.id=provider_2"),secret)).toBeNull();
    expect(verifiedWebhookId(request(signature+",ts=2"),secret)).toBeNull();
  });
});
describe("local account boundaries",()=>{
  afterEach(()=>vi.unstubAllGlobals());
  it("does not expose legacy or other-account data and clears only the specified account",()=>{
    const data=new Map<string,string>([[LOCAL_KEYS.draft,"owner unknown"]]);
    vi.stubGlobal("localStorage",{getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>data.set(k,v),removeItem:(k:string)=>data.delete(k)});
    expect(accountStorage("a").get(LOCAL_KEYS.draft)).toBeNull();
    accountStorage("a").set(LOCAL_KEYS.draft,"a");
    accountStorage("b").set(LOCAL_KEYS.draft,"b");
    expect(accountStorage("").get(LOCAL_KEYS.draft)).toBeNull();
    clearAccountStorage("a");
    expect(accountStorage("a").get(LOCAL_KEYS.draft)).toBeNull();
    expect(accountStorage("b").get(LOCAL_KEYS.draft)).toBe("b");
    expect(data.has(LOCAL_KEYS.draft)).toBe(false);
  });
  it("deduplicates downloads and discards stale data even after switching back",async()=>{
    const cache=createAccountCache("empty");
    const first=deferred<string>();
    const fetcher=vi.fn(()=>first.promise);
    const a=cache.load("a",fetcher);const b=cache.load("a",fetcher);
    cache.clear("a");
    await cache.load("a",async()=>"new");
    first.resolve("old");await Promise.all([a,b]);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(cache.get("a")).toBe("new");
    expect(cache.get("b")).toBe("empty");
  });
  it("retains all nodes in a large graph with finite bounded positions",()=>{
    const pos=calcularLayout(1500,[],900,620);
    expect(pos).toHaveLength(1500);
    expect(pos.every(p=>p.x>=0&&p.x<=900&&p.y>=0&&p.y<=620)).toBe(true);
  });
});
describe("AI payload validation",()=>{
  it("rejects malformed payloads and oversized non-audio input",async()=>{
    await expect(readBody(req('{"acao":"buscar"}'))).resolves.toEqual({acao:"buscar"});
    await expect(readBody(req('null'))).rejects.toMatchObject({status:400});
    await expect(readBody(req(JSON.stringify({acao:"buscar",consulta:"x".repeat(400000)})))).rejects.toMatchObject({status:413});
    expect(()=>readHistory([{role:"system",content:"x"}],20)).toThrow();
    expect(()=>readHistory([{role:"user",content:{x:1}}],20)).toThrow();
    const history=readHistory(Array.from({length:20},()=>({role:"user",content:"x".repeat(8000)})),20);
    expect(history.reduce((n,h)=>n+h.content.length,0)).toBe(32000);
    expect(boundedInt(-1,20,50)).toBe(1);
    expect(boundedInt(Infinity,20,50)).toBe(20);
  });
  it("accepts valid canonical WAV and rejects tampered audio",()=>{
    const wav=Buffer.alloc(46);
    wav.write("RIFF");wav.writeUInt32LE(38,4);wav.write("WAVEfmt ",8);
    wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);
    wav.writeUInt32LE(16000,24);wav.writeUInt32LE(32000,28);
    wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write("data",36);wav.writeUInt32LE(2,40);
    expect(validateAudio({audio:wav.toString("base64"),mime:"audio/wav"}).seconds).toBe(1);
    wav.writeUInt32LE(99,40);
    expect(()=>validateAudio({audio:wav.toString("base64"),mime:"audio/wav"})).toThrow();
    expect(()=>validateAudio({audio:"!!!",mime:"audio/wav"})).toThrow();
  });
});
