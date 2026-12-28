import { reviewLaunch, respondError } from "@/lib/billing-server";
import { reviewInvites } from "@/lib/server/invite-review";
import { bearerToken, privateJson } from "@/lib/server/http";

export const maxDuration = 60;
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || bearerToken(request) !== secret) return privateJson({}, 401);
  try {
    const [launch, invites] = await Promise.allSettled([reviewLaunch(),reviewInvites()]);
    if (launch.status === "rejected") throw launch.reason;
    if (invites.status === "rejected") throw invites.reason;
    return privateJson({ ...launch.value, invites: invites.value });
  }
  catch (e) { return respondError(e); }
}
