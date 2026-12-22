import "server-only";
import {createClient} from "@supabase/supabase-js";
import {bearerToken} from "./http";

export class ServerAuthError extends Error {
  constructor(public status:401|503){super(status===401?"Please sign in.":"Authentication unavailable.");}
}

// Only the public project key; authority always comes from the verified caller.
export function createServerDb(token?:string,timeoutMs=10000) {
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL, key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if(!url||!key)throw new ServerAuthError(503);
  return createClient(url,key,{
    auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},
    global:{
      ...(token?{headers:{Authorization:"Bearer "+token}}:{}),
      fetch:(input,init)=>fetch(input,{...init,cache:"no-store",
        signal:init?.signal?AbortSignal.any([init.signal,AbortSignal.timeout(timeoutMs)]):AbortSignal.timeout(timeoutMs)}),
    },
  });
}
export async function authenticatedDb(request:Request){
  const token=bearerToken(request);
  if(!token)throw new ServerAuthError(401);
  const db=createServerDb(token);
  const {data,error}=await db.auth.getUser(token);
  if(error||!data?.user) {
    // Provider outages are not invalid credentials.
    const status=error?.status;
    throw new ServerAuthError(status===undefined||status===0||status>=500?503:401);
  }
  if(data.user.is_anonymous)throw new ServerAuthError(401);
  const {data:active,error:sessionError}=await db.rpc("sc_session_active");
  if(sessionError)throw new ServerAuthError(503);
  if(active!==true)throw new ServerAuthError(401);
  return {db,user:data.user,token};
}
