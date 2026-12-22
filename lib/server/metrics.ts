import "server-only";
import {createServerDb} from "./supabase";
import {privateText} from "./http";
import type {JourneyEvent} from "@/lib/journey";
export async function recordMetric(event?:JourneyEvent){
  const key=process.env.SC_LOGIN_METRIC_KEY;
  if(!key)return privateText(null,503);
  try{
    const db=createServerDb(undefined,5000);
    const {error}=event?await db.rpc("sc_record_journey_event",{p_key:key,p_event:event}):
      await db.rpc("sc_record_login_visit",{p_key:key});
    return privateText(null,error?503:204);
  }catch{return privateText(null,503);}
}
