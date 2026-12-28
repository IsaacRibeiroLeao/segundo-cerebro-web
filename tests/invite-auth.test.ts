import {afterEach,beforeEach,describe,expect,it,vi} from "vitest";
const f=vi.hoisted(()=>({
  cookies:new Map<string,string>(),
  cookieSet:vi.fn(),
  rpc:vi.fn(),signUp:vi.fn(),exchange:vi.fn(),oauth:vi.fn(),
  connection:vi.fn(async()=>{}),
  ServerAuthError:class extends Error { constructor(public status:number){super("Auth required");} },
}));
vi.mock("server-only",()=>({}));
vi.mock("next/server",async(importOriginal)=>({...await importOriginal<typeof import("next/server")>(),connection:f.connection}));
vi.mock("next/headers",()=>({cookies:async()=>({
  get:(n:string)=>f.cookies.has(n)?{value:f.cookies.get(n)}:undefined,
  set:(n:string,v:string,options:unknown)=>{ f.cookies.set(n,v); f.cookieSet(n,v,options); }
})}));
vi.mock("@/lib/server/supabase",()=>({createServerDb:()=>({rpc:f.rpc,auth:{signUp:f.signUp}}),ServerAuthError:f.ServerAuthError,authenticatedDb:async()=>{throw new f.ServerAuthError(401);}}));
vi.mock("@supabase/supabase-js",()=>({createClient:(_u:string,_k:string,opts:{auth:{storage:{
  getItem:(k:string)=>string|null;setItem:(k:string,v:string)=>void;removeItem:(k:string)=>void;
}}})=>({auth:{
  signInWithOAuth:async()=>{opts.auth.storage.setItem("sb-test-auth-token-code-verifier","test-verifier");return f.oauth();},
  exchangeCodeForSession:async(code:string)=>f.exchange(code,opts.auth.storage.getItem("sb-test-auth-token-code-verifier")),
}})}));
import {GET as inviteStatus} from "@/app/api/invites/route";
import {GET as inviteLink} from "@/app/convite/[code]/route";
import {GET as signupStatus,POST as email} from "@/app/api/invites/signup/route";
import {POST as google} from "@/app/api/invites/google/route";
const intent="11111111-1111-4111-8111-111111111111",attempt="22222222-2222-4222-8222-222222222222",user="33333333-3333-4333-8333-333333333333";
const req=(body:unknown,origin="https://example.invalid")=>new Request("https://example.invalid/api/invites/signup",{method:"POST",headers:{origin,"content-type":"application/json"},body:JSON.stringify(body)});
describe("server-mediated invite signup",()=>{
  beforeEach(()=>{
    vi.stubEnv("SC_INVITES_ENABLED","true");vi.stubEnv("SC_INVITES_SERVER_KEY","a".repeat(64));
    vi.stubEnv("SC_GOOGLE_LOGIN_ENABLED","true");
    f.cookies.clear();f.cookies.set("sc_invite_intent",intent);f.connection.mockClear();
    f.rpc.mockReset();f.signUp.mockReset();f.cookieSet.mockReset();f.oauth.mockReset();f.exchange.mockReset();
    f.rpc.mockImplementation(async (_name:string,args:{p_action:string})=>({data:args.p_action==="begin"?{attempt}:true,error:null}));
  });
  afterEach(()=>{vi.unstubAllEnvs();vi.unstubAllGlobals();});
  it("skips the special signup when disabled and rejects cross-origin writes",async()=>{
    vi.stubEnv("SC_INVITES_ENABLED","false");
    expect(await (await signupStatus()).json()).toEqual({active:false});
    expect(await (await email(req({}))).json()).toEqual({handled:false});
    expect((await email(req({},"https://other.invalid"))).status).toBe(403);
    expect(f.rpc).not.toHaveBeenCalled();expect(f.signUp).not.toHaveBeenCalled();
  });
  it("waits for an incoming request before reading either flag state on all three GET routes",async()=>{
    const request=new Request("https://example.invalid/convite/invalid");
    const params=Promise.resolve({code:"invalid"});
    vi.stubEnv("SC_INVITES_ENABLED","false");
    const disabled=await inviteStatus(request);
    expect(await disabled.json()).toEqual({enabled:false});
    expect(disabled.headers.get("cache-control")).toContain("no-store");
    expect(await (await signupStatus()).json()).toEqual({active:false});
    expect((await inviteLink(request,{params})).status).toBe(303);
    expect(f.connection).toHaveBeenCalledTimes(3);
    vi.stubEnv("SC_INVITES_ENABLED","true");
    expect((await inviteStatus(request)).status).toBe(401);
    expect(await (await signupStatus()).json()).toEqual({active:true});
    expect((await inviteLink(request,{params})).headers.get("location")).toBe("https://example.invalid/cadastro");
    expect(f.connection).toHaveBeenCalledTimes(6);
    expect(f.rpc).not.toHaveBeenCalled();
  });
  it("binds only the user returned by provider signup, including confirmation pending",async()=>{
    f.signUp.mockResolvedValue({data:{user:{id:user},session:null},error:null});
    const response=await email(req({email:"fixture@example.invalid",password:"SecureFixture!1",user_id:"attacker"}));
    expect(await response.json()).toMatchObject({handled:true,linked:true,session:null});
    expect(f.rpc.mock.calls[1][1].p_data).toEqual({intent,attempt,user_id:user});
    expect(f.cookieSet).toHaveBeenCalledWith("sc_invite_intent","",expect.objectContaining({httpOnly:true,secure:true,maxAge:0}));
  });
  it("keeps the Google verifier in an HttpOnly cookie and binds after code exchange",async()=>{
    vi.stubGlobal("fetch",vi.fn(async()=>Response.json({external:{google:true},mailer_autoconfirm:false,disable_signup:false})));
    f.oauth.mockResolvedValue({data:{url:"https://provider.invalid/authorize"},error:null});
    const start=await google(req({action:"start"}));
    expect(await start.json()).toEqual({handled:true,url:"https://provider.invalid/authorize"});
    expect(f.cookieSet).toHaveBeenCalledWith("sc_invite_oauth",expect.stringContaining("test-verifier"),expect.objectContaining({httpOnly:true,secure:true,maxAge:1800}));
    f.exchange.mockResolvedValue({data:{user:{id:user},session:{access_token:"fixture-access",refresh_token:"fixture-refresh"}},error:null});
    const finish=await google(req({action:"finish",code:"fixture-code",user_id:"attacker"}));
    expect(await finish.json()).toMatchObject({handled:true,linked:true,session:{access_token:"fixture-access"}});
    expect(f.exchange).toHaveBeenCalledWith("fixture-code","test-verifier");
    expect(f.rpc.mock.calls[1][1].p_data).toEqual({intent,attempt,user_id:user});
  });
});
