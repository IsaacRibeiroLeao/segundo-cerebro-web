import { reviewLaunch, respondError } from "@/lib/billing-server";
import { bearerToken, privateJson } from "@/lib/server/http";

export const maxDuration = 60;
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || bearerToken(request) !== secret) return privateJson({}, 401);
  try { return privateJson(await reviewLaunch()); }
  catch (e) { return respondError(e); }
}
