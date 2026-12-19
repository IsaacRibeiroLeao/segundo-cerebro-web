import { createClient } from "@supabase/supabase-js";

const headers = {
  "Cache-Control": "private, no-store, max-age=0",
  "Pragma": "no-cache",
  "Vary": "Authorization",
  "X-Robots-Tag": "noindex, nofollow",
};
const json = (body: object, status = 200) => Response.json(body, { status, headers });

export async function GET(request: Request) {
  const token = request.headers.get("authorization")?.match(/^Bearer ([^\s]+)$/i)?.[1];
  if (!token) return json({ access: "denied" }, 401);
  const url = new URL(request.url);
  const days = Number(url.searchParams.get("days") ?? "30");
  if (![7, 30, 90].includes(days)) return json({ error: "invalid_period" }, 400);

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !anonKey) return json({ error: "unavailable" }, 503);
  try {
    // Use the caller's verified session; never a service role or a client-supplied UUID.
    const db = createClient(supabaseUrl, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { headers: { Authorization: "Bearer " + token }, fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }) },
    });
    const { data: identity, error: authError } = await db.auth.getUser(token);
    if (authError || !identity.user) return json({ access: "denied" }, 401);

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
    if (!stats || typeof stats !== "object") return json({ error: "unavailable" }, 503);
    return json({ access: "granted", stats });
  } catch {
    // Never log JWTs, the identity or raw database responses.
    return json({ error: "unavailable" }, 503);
  }
}
