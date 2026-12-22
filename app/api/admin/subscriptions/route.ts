import { authenticatedDb, ServerAuthError } from "@/lib/server/supabase";
import { privateJson as reply, bearerToken } from "@/lib/server/http";
import { isSubscriptionFilter, isSubscriptionPage } from "@/lib/admin-subscriptions";

export async function GET(request: Request) {
  const token = bearerToken(request);
  if (!token) return reply({ access: "denied" }, 401);
  const params = new URL(request.url).searchParams;
  const version=params.get("v")==="2"?2:1;
  const filter = params.get("filter") ?? "follow_up";
  const page = Number(params.get("page") ?? "1");
  if (!isSubscriptionFilter(filter) || !Number.isSafeInteger(page) || page < 1 || page > 50_000)
    return reply({ error: "invalid_filter" }, 400);
  try {
    const { db } = await authenticatedDb(request);
    const { data: details, error } = await db.rpc(version===2?"sc_admin_subscription_details_v2":"sc_admin_subscription_details", { p_filter: filter, p_page: page });
    if (error?.code === "42501") return reply({ access: "denied" }, 403);
    if (error || !isSubscriptionPage(details,version) || details.filter !== filter || details.page !== page)
      return reply({ error: "unavailable" }, 503);
    return reply({ access: "granted", details });
  } catch (error) {
    if(error instanceof ServerAuthError && error.status===401)return reply({access:"denied"},401);
    // Never log any personal data or tokens.
    return reply({ error: "unavailable" }, 503);
  }
}
