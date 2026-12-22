import { createClient } from "@supabase/supabase-js";
import { isSubscriptionFilter, isSubscriptionPage } from "@/lib/admin-subscriptions";

const reply = (body: object, status = 200) => Response.json(body, { status, headers: {
  "Cache-Control": "private, no-store, max-age=0",
  "Pragma": "no-cache",
  "Vary": "Authorization",
  "X-Robots-Tag": "noindex, nofollow",
}});

export async function GET(request: Request) {
  const token = request.headers.get("authorization")?.match(/^Bearer ([^\s]+)$/i)?.[1];
  if (!token) return reply({ access: "denied" }, 401);
  const params = new URL(request.url).searchParams;
  const version=params.get("v")==="2"?2:1;
  const filter = params.get("filter") ?? "follow_up";
  const page = Number(params.get("page") ?? "1");
  if (!isSubscriptionFilter(filter) || !Number.isSafeInteger(page) || page < 1 || page > 50_000)
    return reply({ error: "invalid_filter" }, 400);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) return reply({ error: "unavailable" }, 503);
  try {
    // This endpoint never uses elevated credentials. The RPC repeats the
    // administrator allowlist, live session and TOTP checks before querying.
    const db = createClient(url, anon, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { headers: { Authorization: "Bearer " + token }, fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }) },
    });
    const { data: identity, error: authError } = await db.auth.getUser(token);
    if (authError || !identity.user) return reply({ access: "denied" }, 401);
    const { data: details, error } = await db.rpc(version===2?"sc_admin_subscription_details_v2":"sc_admin_subscription_details", { p_filter: filter, p_page: page });
    if (error?.code === "42501") return reply({ access: "denied" }, 403);
    if (error || !isSubscriptionPage(details,version) || details.filter !== filter || details.page !== page)
      return reply({ error: "unavailable" }, 503);
    return reply({ access: "granted", details });
  } catch {
    // Never log any personal data or tokens.
    return reply({ error: "unavailable" }, 503);
  }
}
