import {journeyRequest} from "@/lib/journey";
import {recordMetric} from "@/lib/server/metrics";
import {privateText} from "@/lib/server/http";

export async function POST(request:Request){
  const event=journeyRequest(request);
  return event?recordMetric(event):privateText(null,403);
}
