import { authenticatedDb, ServerAuthError } from "@/lib/server/supabase";
import { privateJson as json, bearerToken } from "@/lib/server/http";
import { inviteBackend, inviteEnabled } from "@/lib/server/invites";
import { isInviteStats, isAdminStats, isDailyActivity } from "@/lib/admin-stats";

export async function GET(request: Request) {
  const token = bearerToken(request);
  if (!token) return json({ access: "denied" }, 401);
  const url = new URL(request.url);
  const days = Number(url.searchParams.get("days") ?? "30");
  if (![7, 30, 90].includes(days)) return json({ error: "invalid_period" }, 400);

  try {
    const { db } = await authenticatedDb(request);
    const { data: access, error: accessError } = await db.rpc("sc_admin_access");
    if (accessError) return json({ error: "unavailable" }, 503);
    if (access !== "granted") return json({ access: access === "mfa_required" ? "mfa_required" : "denied" }, 403);
    if (url.searchParams.get("access") === "1") return json({ access: "granted" });

    // The database repeats authorization and MFA checks for every stats call.
    const { data: stats, error } = await db.rpc("sc_admin_stats", { p_days: days });
    if (error) {
      if (error.code === "42501") return json({ access: "denied" }, 403);
      return json({ error: "unavailable" }, 503);
    }
    if (!isAdminStats(stats)) return json({ error: "unavailable" }, 503);
    // A missing activity migration must not take down the rest of the dashboard.
    const { data: activity } = await db.rpc("sc_admin_daily_activity");
    if (isDailyActivity(activity, stats.today)) stats.activity = activity;
    if (inviteEnabled()) {
      // The existing verified AAL2 access check above is required before
      // querying aggregate invitation data. Fail independently of other KPIs.
      try {
        const invites = await inviteBackend("admin");
        if (isInviteStats(invites)) stats.invites = invites;
      } catch { /* Existing dashboard remains available. */ }
    }
    return json({ access: "granted", stats });
  } catch (error) {
    if(error instanceof ServerAuthError && error.status===401)return json({access:"denied"},401);
    // Never log JWTs, the identity or raw database responses.
    return json({ error: "unavailable" }, 503);
  }
}
