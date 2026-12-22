import {isLoginVisitRequest} from "@/lib/login-visit";
import {recordMetric} from "@/lib/server/metrics";
import {privateText} from "@/lib/server/http";

export async function POST(request:Request){
  if(!isLoginVisitRequest(request))return privateText(null,403);
  return recordMetric();
}
